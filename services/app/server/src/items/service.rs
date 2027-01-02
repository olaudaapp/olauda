use super::{
    attachments::{self, AttachmentDto},
    category::{ItemCategory, ItemType},
    completions,
    dto::{
        CreateItemDto, ItemCompletionsDto, ItemDto, ItemEditorDto, ItemListDto,
        SolutionStreamEvent, UpdateItemDto,
    },
    duplicates::{self, NewTask},
    exam_conflicts,
    privacy::{self, PrivacyChange},
    solution::{self, SolutionLength, SolutionTarget},
    solvable::SolvabilityChecks,
    subject::{ResolvedSubject, resolve_subject},
    timing::{DueTimeDto, IndividualDatesDto, allows_individual_dates, validate_timing},
};
use crate::{
    activity_log::record_activity,
    common::{
        cloudinary::Cloudinary, gemini::Gemini, generation_limits::GenerationLimits,
        names::DisplayName, text::DisplayText, wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    identity::content_actor::ContentActor,
    realtime::{
        event::{AdminTopic, Notice, publish},
        feed::ndjson_response,
    },
    state::AppState,
};
use axum::response::Response;
use chrono::{DateTime, NaiveDate, Utc};
use futures_util::{future::try_join_all, stream};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::{collections::HashMap, net::IpAddr};
use uuid::Uuid;

pub(crate) const TITLE_MAX_CHARS: usize = 60;
const DESCRIPTION_MAX_CHARS: usize = 1000;

/// A description as stored: blank text clears it.
fn parse_description(raw: &str) -> AppResult<String> {
    Ok(
        DisplayText::parse_optional(Some(raw), DESCRIPTION_MAX_CHARS, "description")?
            .map(|text| text.as_str().to_owned())
            .unwrap_or_default(),
    )
}

#[derive(Default)]
pub struct GetItemsFilter {
    pub category: Option<ItemCategory>,
    pub r#type: Option<ItemType>,
    pub archived: bool,
    pub subject_id: Option<Uuid>,
    pub hide_checked: bool,
    pub personalized: bool,
}

/// The columns both task queries read.
struct ItemRow {
    id: Uuid,
    category: ItemCategory,
    r#type: Option<ItemType>,
    title: String,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
    subject_name: String,
    course_name: Option<String>,
    description: String,
    due_date: DateTime<Utc>,
    due_time_kind: Option<String>,
    due_slot: Option<i16>,
    due_time_mins: Option<i16>,
    due_latest_date: Option<NaiveDate>,
    individual_in_lessons: Option<bool>,
    length_mins: Option<i16>,
    created_by: Option<Uuid>,
    editor_note: String,
    solvable: bool,
    solution: Option<String>,
    private: bool,
    revision: i32,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    creator_name: Option<String>,
    creator_email: Option<String>,
    takes_course: bool,
    pinned: bool,
}

impl ItemRow {
    fn into_dto(
        self,
        attachments: Vec<AttachmentDto>,
        editors: Vec<ItemEditorDto>,
        include_creator_email: bool,
        generation_configured: bool,
    ) -> ItemDto {
        let is_assignment = self.category == ItemCategory::Assignment;
        let solution = is_assignment.then_some(self.solution).flatten();
        let can_generate_solution =
            is_assignment && self.solvable && solution.is_none() && generation_configured;
        let due_time = DueTimeDto::from_columns(
            self.due_time_kind.as_deref(),
            self.due_slot,
            self.due_time_mins,
        );
        let individual_dates =
            IndividualDatesDto::from_columns(self.due_latest_date, self.individual_in_lessons);
        ItemDto {
            id: self.id,
            category: self.category,
            r#type: self.r#type,
            title: self.title,
            subject_id: self.subject_id,
            course_id: self.course_id,
            subject_name: self.subject_name,
            course_name: self.course_name,
            takes_course: self.takes_course,
            description: self.description,
            attachments,
            due_date: self.due_date,
            due_time,
            individual_dates,
            length_mins: self.length_mins,
            created_by: self.created_by,
            created_by_name: self.creator_name,
            created_by_email: self.creator_email.filter(|_| include_creator_email),
            editors,
            editor_note: self.editor_note,
            can_generate_solution,
            solution,
            private: self.private,
            revision: self.revision,
            created_at: self.created_at,
            updated_at: self.updated_at,
        }
    }
}

/// Every member who has edited each of `item_ids`, latest edit first.
async fn editors_of_items(
    conn: &mut PgConnection,
    item_ids: &[Uuid],
    include_email: bool,
) -> AppResult<HashMap<Uuid, Vec<ItemEditorDto>>> {
    if item_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query!(
        r#"SELECT ie.item_id, ie.user_id, ie.edited_at, u.name AS "name?",
                  u.email AS "email?: String"
           FROM item_editors ie
           LEFT JOIN users u ON u.id = ie.user_id
           WHERE ie.item_id = ANY($1)
           ORDER BY ie.edited_at DESC, ie.id DESC"#,
        item_ids
    )
    .fetch_all(&mut *conn)
    .await?;

    let mut by_item: HashMap<Uuid, Vec<ItemEditorDto>> = HashMap::new();
    for row in rows {
        by_item.entry(row.item_id).or_default().push(ItemEditorDto {
            id: row.user_id,
            name: row.name,
            email: row.email.filter(|_| include_email),
            edited_at: row.edited_at,
        });
    }

    Ok(by_item)
}

/// Everything on the task cascades with it; the asset sweep deletes the files
/// it leaves behind. Returns what to announce, `None` if it was already gone.
pub async fn delete_item_row(conn: &mut PgConnection, id: Uuid) -> AppResult<Option<Vec<Notice>>> {
    let deleted = sqlx::query!(
        r#"DELETE FROM items WHERE id = $1 RETURNING tenant_id, visible_to"#,
        id
    )
    .fetch_optional(conn)
    .await?;

    Ok(deleted.map(|task| {
        vec![
            Notice::task(task.tenant_id, task.visible_to),
            Notice::admin(AdminTopic::Groups),
        ]
    }))
}

/// The written exams that leave no room for another on its day, unless the
/// member knows of them.
async fn exams_in_the_way(
    conn: &mut PgConnection,
    tenant_id: Uuid,
    subject: &ResolvedSubject,
    due_date: DateTime<Utc>,
    confirmed: bool,
) -> AppResult<Vec<Uuid>> {
    // Confirmed ones wait as well, for the next check to count them.
    exam_conflicts::lock_exams(conn, tenant_id).await?;
    if confirmed {
        return Ok(Vec::new());
    }
    exam_conflicts::find_conflicts(conn, tenant_id, subject, due_date).await
}

pub struct ItemsService {
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    solvability: SolvabilityChecks,
    solution_limits: GenerationLimits,
    conversions: Wakeup,
    asset_sweep: Wakeup,
}

impl ItemsService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            gemini: s.gemini.clone(),
            solvability: s.solvability.clone(),
            solution_limits: s.solution_limits.clone(),
            conversions: s.conversions.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    pub async fn get_items(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        f: GetItemsFilter,
        include_creator_email: bool,
    ) -> AppResult<ItemListDto> {
        // A task for a single course reaches that course's members; one for the
        // whole subject reaches everybody taking any of its courses.
        // Unpinned tasks drop into the archive once checked, by default on or
        // after their due day (which the member's task settings can change),
        // and once past due when they belong to a course the member does not
        // take, since nobody expects them to tick those off.
        let mut rows = sqlx::query_as!(
            ItemRow,
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType", i.title,
                      i.subject_id, i.course_id,
                      COALESCE(s.name, i.custom_subject) as "subject_name!", c.name as "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date,
                      i.due_time_kind, i.due_slot, i.due_time_mins,
                      i.due_latest_date, i.individual_in_lessons, i.length_mins,
                      i.created_by as "created_by?: Uuid", COALESCE(i.editor_note, '') AS "editor_note!",
                      i.solvable AND g.ai_processing AS "solvable!",
                      (
                          SELECT sol.solution FROM item_solutions sol
                          WHERE sol.item_id = i.id
                            AND sol.length = COALESCE(me.preferences->'tasks'->>'solutionLength', 'standard')
                      ) AS "solution?",
                      i.visible_to IS NOT NULL AS "private!",
                      i.revision, i.created_at, i.updated_at,
                      u.name AS "creator_name?", u.email as "creator_email?: String",
                      m.takes_course as "takes_course!",
                      i.id IN (SELECT item_id FROM pinned_items WHERE user_id = $2) AS "pinned!"
               FROM items i
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               LEFT JOIN users u ON u.id = i.created_by
               LEFT JOIN user_item_visibility v ON v.item_id = i.id AND v.user_id = $2
               LEFT JOIN users me ON me.id = $2
               JOIN groups g ON g.id = i.tenant_id
               CROSS JOIN LATERAL (
                   SELECT (
                       i.subject_id IS NULL
                       OR s.category = 'core'
                       OR NOT EXISTS (SELECT 1 FROM courses sc WHERE sc.subject_id = i.subject_id)
                       OR EXISTS (
                           SELECT 1 FROM user_courses uc
                           WHERE uc.user_id = $2
                             AND uc.subject_id = i.subject_id
                             AND (i.course_id IS NULL OR uc.course_id = i.course_id)
                       )
                   ) AS takes_course
               ) m
               CROSS JOIN LATERAL (
                   SELECT (
                       i.id NOT IN (SELECT item_id FROM pinned_items WHERE user_id = $2)
                       AND (
                           (
                               NOT m.takes_course
                               AND i.due_date < now()
                           )
                           OR (
                               i.id IN (SELECT item_id FROM keep_checked WHERE user_id = $2)
                               AND CASE COALESCE(me.preferences->'tasks'->>'archiveChecked', 'afterDueDate')
                                   WHEN 'always' THEN true
                                   WHEN 'never' THEN false
                                   ELSE (i.due_date AT TIME ZONE g.time_zone)::date <= (now() AT TIME ZONE g.time_zone)::date
                               END
                           )
                       )
                   ) AS naturally_old
               ) o
               WHERE i.tenant_id = $1
                 AND (i.visible_to IS NULL OR i.visible_to = $2)
                 AND ($3::text IS NULL OR i.category = $3)
                 AND ($7::text IS NULL OR i.type = $7)
                 AND (
                     ($4::boolean AND (v.status = 'archived' OR o.naturally_old) AND v.status IS DISTINCT FROM 'kept')
                     OR
                     (NOT $4::boolean AND (v.status = 'kept' OR NOT o.naturally_old) AND v.status IS DISTINCT FROM 'archived')
                 )
                 AND (
                     $5::boolean IS FALSE
                     OR i.id NOT IN (SELECT item_id FROM keep_checked WHERE user_id = $2)
                 )
                 AND (
                     $6::uuid IS NULL
                     OR i.subject_id = $6
                     OR i.id IN (SELECT item_id FROM pinned_items WHERE user_id = $2)
                 )
               -- Tasks due at the same time keep one order across loads, or
               -- every refetch could swap them on screen.
               ORDER BY i.due_date ASC, i.created_at ASC, i.id ASC"#,
            tenant_id,
            user_id,
            f.category.map(ItemCategory::as_str),
            f.archived,
            f.hide_checked,
            f.subject_id,
            f.r#type.map(ItemType::as_str)
        )
        .fetch_all(&self.db)
        .await?;

        // Filtering here instead of in SQL lets one query also tell how many
        // items the member's course selection hid.
        let row_count = rows.len();
        if f.personalized {
            rows.retain(|row| row.takes_course || row.pinned);
        }
        let hidden_by_courses = row_count - rows.len();

        if f.archived {
            rows.sort_by_key(|row| std::cmp::Reverse(row.due_date));
        }

        let item_ids: Vec<Uuid> = rows.iter().map(|r| r.id).collect();
        let mut conn = self.db.acquire().await?;
        let mut attachments = attachments::of_items(
            &mut conn,
            &self.cloudinary,
            &item_ids,
            include_creator_email,
        )
        .await?;
        let mut editors = editors_of_items(&mut conn, &item_ids, include_creator_email).await?;

        let generation_configured = self.gemini.generation_configured();
        let items: Vec<ItemDto> = rows
            .into_iter()
            .map(|row| {
                let attachments = attachments.remove(&row.id).unwrap_or_default();
                let editors = editors.remove(&row.id).unwrap_or_default();
                row.into_dto(
                    attachments,
                    editors,
                    include_creator_email,
                    generation_configured,
                )
            })
            .collect();

        let has_any_items = if !items.is_empty() || hidden_by_courses > 0 {
            true
        } else {
            sqlx::query_scalar!(
                r#"SELECT EXISTS(
                       SELECT 1 FROM items
                       WHERE tenant_id = $1 AND (visible_to IS NULL OR visible_to = $2)
                   ) AS "exists!""#,
                tenant_id,
                user_id
            )
            .fetch_one(&mut *conn)
            .await?
        };

        Ok(ItemListDto {
            items,
            hidden_by_courses,
            has_any_items,
        })
    }

    pub async fn get_item_by_id(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        include_creator_email: bool,
    ) -> AppResult<ItemDto> {
        let row = sqlx::query_as!(
            ItemRow,
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType", i.title,
                      i.subject_id, i.course_id,
                      COALESCE(s.name, i.custom_subject) as "subject_name!", c.name as "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date AS "due_date!",
                      i.due_time_kind, i.due_slot, i.due_time_mins,
                      i.due_latest_date, i.individual_in_lessons, i.length_mins,
                      i.created_by AS "created_by?: Uuid", COALESCE(i.editor_note, '') AS "editor_note!",
                      i.solvable AND g.ai_processing AS "solvable!",
                      (
                          SELECT sol.solution FROM item_solutions sol
                          WHERE sol.item_id = i.id
                            AND sol.length = COALESCE(me.preferences->'tasks'->>'solutionLength', 'standard')
                      ) AS "solution?",
                      i.visible_to IS NOT NULL AS "private!",
                      i.revision, i.created_at, i.updated_at,
                      u.name AS "creator_name?", u.email as "creator_email?: String",
                      (
                          i.subject_id IS NULL
                          OR s.category = 'core'
                          OR NOT EXISTS (SELECT 1 FROM courses sc WHERE sc.subject_id = i.subject_id)
                          OR EXISTS (
                              SELECT 1 FROM user_courses uc
                              WHERE uc.user_id = $3
                                AND uc.subject_id = i.subject_id
                                AND (i.course_id IS NULL OR uc.course_id = i.course_id)
                          )
                      ) as "takes_course!",
                      i.id IN (SELECT item_id FROM pinned_items WHERE user_id = $3) AS "pinned!"
               FROM items i
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               LEFT JOIN users u ON u.id = i.created_by
               LEFT JOIN users me ON me.id = $3
               JOIN groups g ON g.id = i.tenant_id
               WHERE i.id = $1 AND i.tenant_id = $2
                 AND (i.visible_to IS NULL OR i.visible_to = $3)"#,
            id,
            tenant_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let mut conn = self.db.acquire().await?;
        let item_attachments =
            attachments::of_item(&mut conn, &self.cloudinary, row.id, include_creator_email)
                .await?;
        let item_editors = editors_of_items(&mut conn, &[row.id], include_creator_email)
            .await?
            .remove(&row.id)
            .unwrap_or_default();
        Ok(row.into_dto(
            item_attachments,
            item_editors,
            include_creator_email,
            self.gemini.generation_configured(),
        ))
    }

    pub async fn get_completions(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
    ) -> AppResult<ItemCompletionsDto> {
        let mut conn = self.db.acquire().await?;

        Ok(ItemCompletionsDto {
            by_others: completions::by_others(&mut conn, tenant_id, user_id).await?,
        })
    }

    async fn ensure_dalton_enabled(&self, tenant_id: Uuid) -> AppResult<()> {
        let dalton_enabled = sqlx::query_scalar!(
            r#"SELECT dalton_enabled FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .unwrap_or(false);

        if !dalton_enabled {
            return Err(AppError::bad_request(
                "Dalton is not enabled for this group.",
            ));
        }
        Ok(())
    }

    pub async fn create_item(
        &self,
        tenant_id: Uuid,
        actor: ContentActor,
        dto: &CreateItemDto,
    ) -> AppResult<Uuid> {
        let title = DisplayName::parse(&dto.title, TITLE_MAX_CHARS, "title")?;
        let description = parse_description(dto.description.as_deref().unwrap_or(""))?;
        let due_date = dto.due_date;

        if let Some(item_type) = dto.r#type {
            item_type.ensure_valid_for(dto.category)?;
        }

        let earliest_date = if dto.individual_dates.is_some() {
            sqlx::query_scalar!(
                r#"SELECT ($2::timestamptz AT TIME ZONE g.time_zone)::date AS "day!"
                   FROM groups g
                   WHERE g.id = $1"#,
                tenant_id,
                due_date
            )
            .fetch_optional(&self.db)
            .await?
        } else {
            None
        };
        validate_timing(
            dto.category,
            dto.r#type,
            earliest_date,
            dto.due_time,
            dto.individual_dates,
            dto.length_mins,
        )?;

        let attachment_ids = dto.attachment_ids.as_slice();
        // Every attachment of a new task is the creator's own. Superadmins are
        // exempt from per-task attachment caps.
        if !actor.is_superadmin {
            dto.category
                .attachment_quota()
                .ensure_room_for(attachment_ids.len(), 0, 0)?;
        }

        // Only groups that enabled Dalton may mark an assignment as Dalton.
        if dto.r#type == Some(ItemType::Dalton) {
            self.ensure_dalton_enabled(tenant_id).await?;
        }

        let subject = resolve_subject(&self.db, tenant_id, &dto.subject).await?;

        if !dto.private && !dto.confirm_duplicate {
            let task = NewTask {
                category: dto.category,
                item_type: dto.r#type,
                title: title.as_str(),
                subject: &subject,
                description: &description,
                due_date,
            };
            self.ensure_no_duplicate(tenant_id, actor, &task).await?;
        }

        let mut tx = self.db.begin().await?;

        if !dto.private && dto.r#type == Some(ItemType::WrittenExam) {
            let confirmed = dto.confirm_exam_conflict;
            let exams = exams_in_the_way(&mut tx, tenant_id, &subject, due_date, confirmed).await?;
            if !exams.is_empty() {
                tx.rollback().await?;
                return Err(self.exam_conflict(tenant_id, exams, actor.user_id).await?);
            }
        }

        let (due_time_kind, due_slot, due_time_mins) = DueTimeDto::columns_of(dto.due_time);
        let (due_latest_date, individual_in_lessons) =
            IndividualDatesDto::columns_of(dto.individual_dates);

        let visible_to = dto.private.then_some(actor.user_id);
        let row = sqlx::query!(
            r#"INSERT INTO items (
                   category, type, title, subject_id, course_id, custom_subject,
                   description, due_date, due_time_kind, due_slot, due_time_mins,
                   due_latest_date, individual_in_lessons, length_mins,
                   created_by, tenant_id, visible_to
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
               RETURNING id"#,
            dto.category.as_str(),
            dto.r#type.map(ItemType::as_str),
            title.as_str(),
            subject.subject_id(),
            subject.course_id(),
            subject.custom_name(),
            description,
            due_date,
            due_time_kind,
            due_slot,
            due_time_mins,
            due_latest_date,
            individual_in_lessons,
            dto.length_mins,
            actor.user_id,
            tenant_id,
            visible_to
        )
        .fetch_one(&mut *tx)
        .await?;

        attachments::attach(&mut tx, row.id, actor.user_id, attachment_ids).await?;

        record_activity(
            &mut *tx,
            actor.user_id,
            "item:create",
            json!({ "id": row.id, "category": dto.category, "type": dto.r#type }),
        )
        .await?;

        publish(
            &mut *tx,
            [
                Notice::task(tenant_id, visible_to),
                Notice::admin(AdminTopic::Groups),
            ],
        )
        .await?;
        tx.commit().await?;
        if !attachment_ids.is_empty() {
            self.conversions.wake();
        }
        if dto.category == ItemCategory::Assignment && actor.ai_processing_allowed {
            self.solvability.request(tenant_id, row.id);
        }

        Ok(row.id)
    }

    /// Refuses a task the group has already, naming that one.
    async fn ensure_no_duplicate(
        &self,
        tenant_id: Uuid,
        actor: ContentActor,
        task: &NewTask<'_>,
    ) -> AppResult<()> {
        let gemini = actor.ai_processing_allowed.then_some(&self.gemini);
        let Some(id) = duplicates::find_duplicate(&self.db, gemini, tenant_id, task).await? else {
            return Ok(());
        };
        let duplicate = self
            .get_item_by_id(tenant_id, actor.user_id, id, false)
            .await?;
        Err(AppError::DuplicateItem(Box::new(duplicate)))
    }

    /// Names the written exams that leave no room for another on their day.
    async fn exam_conflict(
        &self,
        tenant_id: Uuid,
        exams: Vec<Uuid>,
        user_id: Uuid,
    ) -> AppResult<AppError> {
        let conflicts = try_join_all(
            exams
                .into_iter()
                .map(|id| self.get_item_by_id(tenant_id, user_id, id, false)),
        )
        .await?;
        Ok(AppError::ExamConflict(conflicts))
    }

    pub async fn update_item(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        actor: ContentActor,
        dto: &UpdateItemDto,
    ) -> AppResult<()> {
        let title = dto
            .title
            .as_deref()
            .map(|t| DisplayName::parse(t, TITLE_MAX_CHARS, "title"))
            .transpose()?;
        let description = dto
            .description
            .as_deref()
            .map(parse_description)
            .transpose()?;

        // Sharing a private task adds it to the group, so what stands in the way
        // of a new one is looked for first.
        let shared = match dto.private {
            Some(false) => Some(
                self.get_item_by_id(tenant_id, actor.user_id, id, false)
                    .await?,
            )
            .filter(|task| task.private),
            _ => None,
        };
        if shared.is_some() && !actor.can_create_tasks {
            return Err(AppError::forbidden("Not allowed to add tasks."));
        }
        let current_subject = shared.as_ref().map(ItemDto::subject);
        let subject = match dto.subject.as_ref().or(current_subject.as_ref()) {
            Some(subject) => Some(resolve_subject(&self.db, tenant_id, subject).await?),
            None => None,
        };
        if let (Some(task), Some(subject)) = (&shared, &subject)
            && !dto.confirm_duplicate
        {
            let task = NewTask {
                category: task.category,
                item_type: dto.r#type.unwrap_or(task.r#type),
                title: title
                    .as_ref()
                    .map_or(task.title.as_str(), DisplayName::as_str),
                subject,
                description: description.as_deref().unwrap_or(&task.description),
                due_date: dto.due_date.unwrap_or(task.due_date),
            };
            self.ensure_no_duplicate(tenant_id, actor, &task).await?;
        }

        let mut tx = self.db.begin().await?;

        let item = sqlx::query!(
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType",
                      i.created_by AS "created_by?: Uuid", i.visible_to, i.revision,
                      i.due_time_kind, i.due_slot, i.due_time_mins,
                      i.due_latest_date, i.individual_in_lessons, i.length_mins,
                      (COALESCE($3, i.due_date) AT TIME ZONE g.time_zone)::date AS "earliest_date!"
               FROM items i
               JOIN groups g ON g.id = i.tenant_id
               WHERE i.id = $1 AND i.tenant_id = $2
                 AND (i.visible_to IS NULL OR i.visible_to = $4)
               FOR UPDATE OF i"#,
            id,
            tenant_id,
            dto.due_date,
            actor.user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;

        if !actor.may_edit_task(item.created_by) {
            return Err(AppError::forbidden("Not allowed to edit this item."));
        }
        if dto
            .revision
            .is_some_and(|revision| revision != item.revision)
        {
            tx.rollback().await?;
            return Err(self.edit_conflict(tenant_id, id, actor.user_id).await?);
        }
        let privacy = PrivacyChange::of(dto.private, item.visible_to);
        match privacy {
            PrivacyChange::None => {}
            PrivacyChange::Hidden => {
                privacy::ensure_only_theirs(&mut tx, id, actor.user_id).await?;
            }
            PrivacyChange::Shared if shared.is_some() => {}
            // Hidden only since it was read above, so nothing was looked for yet.
            PrivacyChange::Shared => {
                tx.rollback().await?;
                return Err(self.edit_conflict(tenant_id, id, actor.user_id).await?);
            }
        }

        if let Some(Some(item_type)) = dto.r#type {
            item_type.ensure_valid_for(item.category)?;
            // Existing Dalton tasks stay editable after Dalton is turned off;
            // only newly applying the Dalton type needs the setting enabled.
            if item_type == ItemType::Dalton && item.r#type != Some(ItemType::Dalton) {
                self.ensure_dalton_enabled(tenant_id).await?;
            }
        }

        let next_type = dto.r#type.unwrap_or(item.r#type);
        let next_due_time = dto.due_time.unwrap_or_else(|| {
            DueTimeDto::from_columns(
                item.due_time_kind.as_deref(),
                item.due_slot,
                item.due_time_mins,
            )
        });
        let next_individual_dates = match dto.individual_dates {
            Some(value) => value,
            None => {
                IndividualDatesDto::from_columns(item.due_latest_date, item.individual_in_lessons)
                    .filter(|_| allows_individual_dates(next_type))
            }
        };
        let next_length_mins = dto.length_mins.unwrap_or(item.length_mins);

        validate_timing(
            item.category,
            next_type,
            Some(item.earliest_date),
            next_due_time,
            next_individual_dates,
            next_length_mins,
        )?;

        if let (PrivacyChange::Shared, Some(ItemType::WrittenExam), Some(task), Some(subject)) =
            (privacy, next_type, &shared, &subject)
        {
            let due_date = dto.due_date.unwrap_or(task.due_date);
            let confirmed = dto.confirm_exam_conflict;
            let exams = exams_in_the_way(&mut tx, tenant_id, subject, due_date, confirmed).await?;
            if !exams.is_empty() {
                tx.rollback().await?;
                return Err(self.exam_conflict(tenant_id, exams, actor.user_id).await?);
            }
        }

        let (due_time_kind, due_slot, due_time_mins) = DueTimeDto::columns_of(next_due_time);
        let (due_latest_date, individual_in_lessons) =
            IndividualDatesDto::columns_of(next_individual_dates);
        let visible_to = match privacy {
            PrivacyChange::None => item.visible_to,
            PrivacyChange::Shared => None,
            PrivacyChange::Hidden => Some(actor.user_id),
        };

        // Fields left out keep their value; a subject replaces all three of
        // its columns, since a custom subject clears the group's and back. For
        // the group, a task is as old as its being shared.
        let asks_something_else = sqlx::query_scalar!(
            r#"UPDATE items
               SET title = COALESCE($2, title),
                   subject_id = CASE WHEN $3 THEN $4 ELSE subject_id END,
                   course_id = CASE WHEN $3 THEN $5 ELSE course_id END,
                   custom_subject = CASE WHEN $3 THEN $6 ELSE custom_subject END,
                   description = COALESCE($7, description),
                   due_date = COALESCE($8, due_date),
                   type = CASE WHEN $9 THEN $10 ELSE type END,
                   due_time_kind = $11,
                   due_slot = $12,
                   due_time_mins = $13,
                   due_latest_date = $14,
                   individual_in_lessons = $15,
                   length_mins = $16,
                   visible_to = $17,
                   created_at = CASE WHEN $18 THEN now() ELSE created_at END,
                   revision = revision + 1,
                   updated_at = now()
               WHERE id = $1
               RETURNING
                   (old.type, old.title, old.subject_id, old.course_id, old.custom_subject,
                    COALESCE(old.description, ''))
                   IS DISTINCT FROM
                   (new.type, new.title, new.subject_id, new.course_id, new.custom_subject,
                    COALESCE(new.description, ''))
                   AS "asks_something_else!""#,
            id,
            title.as_ref().map(DisplayName::as_str),
            subject.is_some(),
            subject.as_ref().and_then(|s| s.subject_id()),
            subject.as_ref().and_then(|s| s.course_id()),
            subject.as_ref().and_then(|s| s.custom_name()),
            description,
            dto.due_date,
            dto.r#type.is_some(),
            dto.r#type.flatten().map(ItemType::as_str),
            due_time_kind,
            due_slot,
            due_time_mins,
            due_latest_date,
            individual_in_lessons,
            next_length_mins,
            visible_to,
            privacy == PrivacyChange::Shared,
        )
        .fetch_one(&mut *tx)
        .await?;
        if asks_something_else {
            solution::discard(&mut tx, &[id]).await?;
        }

        if privacy == PrivacyChange::Shared {
            // Nor did the group see it being edited.
            sqlx::query!(r#"DELETE FROM item_editors WHERE item_id = $1"#, id)
                .execute(&mut *tx)
                .await?;
        } else {
            sqlx::query!(
                r#"INSERT INTO item_editors (item_id, user_id, edited_at)
                   VALUES ($1, $2, now())
                   ON CONFLICT (item_id, user_id) DO UPDATE SET edited_at = now()"#,
                id,
                actor.user_id,
            )
            .execute(&mut *tx)
            .await?;
        }

        record_activity(&mut *tx, actor.user_id, "item:update", json!({ "id": id })).await?;

        publish(&mut *tx, privacy.notices(tenant_id, visible_to)).await?;
        tx.commit().await?;

        if item.category == ItemCategory::Assignment && actor.ai_processing_allowed {
            self.solvability.request(tenant_id, id);
        }

        Ok(())
    }

    /// Names the task as it is now, for the client to say who changed it and
    /// to save on top of it.
    async fn edit_conflict(&self, tenant_id: Uuid, id: Uuid, user_id: Uuid) -> AppResult<AppError> {
        let current = self.get_item_by_id(tenant_id, user_id, id, false).await?;
        Ok(AppError::EditConflict(Some(Box::new(current))))
    }

    pub async fn add_attachment(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
        is_superadmin: bool,
        ai_processing_allowed: bool,
        asset_id: Uuid,
    ) -> AppResult<AttachmentDto> {
        let mut tx = self.db.begin().await?;

        // The row lock serialises concurrent uploads, so parallel requests
        // cannot each see room for one more attachment and overshoot the quota.
        let item = sqlx::query!(
            r#"SELECT category AS "category: ItemCategory", visible_to FROM items
               WHERE id = $1 AND tenant_id = $2
                 AND (visible_to IS NULL OR visible_to = $3)
               FOR UPDATE"#,
            item_id,
            tenant_id,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        if !is_superadmin {
            let held = attachments::count(&mut *tx, item_id, user_id).await?;
            item.category
                .attachment_quota()
                .ensure_room_for(1, held.own, held.total)?;
        }

        let [attachment_id] =
            attachments::attach(&mut tx, item_id, user_id, &[asset_id]).await?[..]
        else {
            return Err(AppError::internal(
                "Attaching one upload yielded another count",
            ));
        };
        solution::discard(&mut tx, &[item_id]).await?;

        sqlx::query!(
            r#"UPDATE items SET updated_at = now() WHERE id = $1"#,
            item_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:attachment:add",
            json!({ "itemId": item_id, "attachmentId": attachment_id }),
        )
        .await?;

        let attachment = attachments::of_item(&mut tx, &self.cloudinary, item_id, is_superadmin)
            .await?
            .into_iter()
            .find(|attachment| attachment.id == attachment_id)
            .ok_or_else(|| AppError::internal("Attachment vanished within its transaction"))?;

        publish(&mut *tx, [Notice::task(tenant_id, item.visible_to)]).await?;
        tx.commit().await?;
        self.conversions.wake();

        if item.category == ItemCategory::Assignment && ai_processing_allowed {
            self.solvability.request(tenant_id, item_id);
        }

        Ok(attachment)
    }

    pub async fn remove_attachment(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        actor: ContentActor,
        attachment_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let item = sqlx::query!(
            r#"SELECT created_by AS "created_by?: Uuid", category AS "category: ItemCategory",
                      visible_to
               FROM items
               WHERE id = $1 AND tenant_id = $2
                 AND (visible_to IS NULL OR visible_to = $3)
               FOR UPDATE"#,
            item_id,
            tenant_id,
            actor.user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let attachment_creator = attachments::creator_of(&mut *tx, item_id, attachment_id).await?;
        if !actor.may_remove_attachment(item.created_by, attachment_creator) {
            return Err(AppError::forbidden(
                "Not allowed to delete this attachment.",
            ));
        }

        attachments::detach(&mut tx, item_id, attachment_id).await?;
        solution::discard(&mut tx, &[item_id]).await?;

        sqlx::query!(
            r#"UPDATE items SET updated_at = now() WHERE id = $1"#,
            item_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            actor.user_id,
            "item:attachment:remove",
            json!({ "itemId": item_id, "attachmentId": attachment_id }),
        )
        .await?;

        publish(&mut *tx, [Notice::task(tenant_id, item.visible_to)]).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        if item.category == ItemCategory::Assignment && actor.ai_processing_allowed {
            self.solvability.request(tenant_id, item_id);
        }

        Ok(())
    }

    pub async fn delete_item(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        actor: ContentActor,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let created_by = sqlx::query_scalar!(
            r#"SELECT created_by FROM items
               WHERE id = $1 AND tenant_id = $2
                 AND (visible_to IS NULL OR visible_to = $3)
               FOR UPDATE"#,
            id,
            tenant_id,
            actor.user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;

        if !actor.may_delete(created_by) {
            return Err(AppError::forbidden("Not allowed to delete this item."));
        }

        let notices = delete_item_row(&mut tx, id)
            .await?
            .ok_or_else(|| AppError::not_found("Not found."))?;

        record_activity(&mut *tx, actor.user_id, "item:delete", json!({ "id": id })).await?;

        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    pub async fn update_item_note(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        user_id: Uuid,
        note: Option<&DisplayText>,
        replaces: Option<&str>,
        ai_processing_allowed: bool,
    ) -> AppResult<String> {
        // The column keeps '' rather than NULL for "no note", as clients expect.
        let note = note.map_or("", DisplayText::as_str);

        let mut tx = self.db.begin().await?;

        let current = sqlx::query_scalar!(
            r#"SELECT COALESCE(editor_note, '') AS "editor_note!" FROM items
               WHERE id = $1 AND tenant_id = $2
                 AND (visible_to IS NULL OR visible_to = $3)
               FOR UPDATE"#,
            id,
            tenant_id,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;
        if replaces.is_some_and(|replaces| replaces != current && note != current) {
            tx.rollback().await?;
            return Err(self.edit_conflict(tenant_id, id, user_id).await?);
        }

        let item = sqlx::query!(
            r#"UPDATE items SET editor_note = $1, updated_at = now()
               WHERE id = $2 AND tenant_id = $3
               RETURNING category AS "category: ItemCategory", visible_to,
                   COALESCE(old.editor_note, '') <> new.editor_note AS "changed!""#,
            note,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;
        if item.changed {
            solution::discard(&mut tx, &[id]).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "item:note:update",
            json!({ "itemId": id }),
        )
        .await?;

        publish(&mut *tx, [Notice::task(tenant_id, item.visible_to)]).await?;
        tx.commit().await?;

        if item.category == ItemCategory::Assignment && ai_processing_allowed {
            self.solvability.request(tenant_id, id);
        }

        Ok(note.to_owned())
    }

    /// Streams and persists a shared solution for a solvable assignment at the
    /// member's chosen length as NDJSON (`application/x-ndjson`), or
    /// immediately emits the saved solution when one of that length exists.
    pub async fn stream_solution(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
        is_superadmin: bool,
        client_ip: Option<IpAddr>,
    ) -> AppResult<Response> {
        let state = sqlx::query!(
            r#"SELECT i.category AS "category: ItemCategory", i.solvable,
                      pref.length AS "length!: SolutionLength",
                      sol.solution AS "solution?"
               FROM items i
               CROSS JOIN LATERAL (
                   SELECT COALESCE(
                       (SELECT preferences->'tasks'->>'solutionLength' FROM users WHERE id = $3),
                       'standard'
                   ) AS length
               ) pref
               LEFT JOIN item_solutions sol ON sol.item_id = i.id AND sol.length = pref.length
               WHERE i.id = $1 AND i.tenant_id = $2
                 AND (i.visible_to IS NULL OR i.visible_to = $3)"#,
            item_id,
            tenant_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        if state.category != ItemCategory::Assignment {
            return Err(AppError::bad_request(
                "Exams cannot be solved automatically.",
            ));
        }

        if let Some(solution) = state.solution {
            let saved = SolutionStreamEvent::Done { solution };
            return Ok(ndjson_response(stream::iter([saved])));
        }

        if !state.solvable {
            return Err(AppError::bad_request(
                "This assignment does not contain enough information to solve automatically.",
            ));
        }

        if !self.gemini.generation_configured() {
            return Err(AppError::gemini_not_configured());
        }

        // Only cache misses call `gemini-helium`; superadmins are exempt.
        if !is_superadmin && let Err(retry_after) = self.solution_limits.check(user_id, client_ip) {
            return Err(AppError::RateLimited { retry_after });
        }

        let events = solution::generate(
            self.db.clone(),
            self.cloudinary.clone(),
            self.gemini.clone(),
            SolutionTarget {
                tenant_id,
                item_id,
                user_id,
                length: state.length,
            },
        );
        Ok(ndjson_response(stream::unfold(
            events,
            |mut events| async move { Some((events.recv().await?, events)) },
        )))
    }
}
