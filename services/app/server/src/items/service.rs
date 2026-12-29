use crate::{
    common::{
        cloudinary::Cloudinary, content_actor::ContentActor, gemini::Gemini,
        generation_limits::GenerationLimits, names::DisplayName, school_week::AbWeek,
        text::DisplayText, wakeup::Wakeup,
    },
    error::{AppError, AppResult, ErrorCode},
    items::{
        attachments::{self, AttachmentDto},
        category::{ItemCategory, ItemType},
        completions,
        dto::{
            CreateItemDto, ItemCompletionsDto, ItemDto, ItemEditorDto, ItemListDto,
            SolutionStreamEvent, UpdateItemDto,
        },
        duplicates::{self, CandidateTask, DraftTask},
        exam_conflicts::{ExamAudience, GroupTimetable, WeeklyLesson},
        solution::{self, SolutionLength},
        solvable::{self, SolvabilityChecks},
        subject::resolve_subject,
        timing::{DueTimeDto, IndividualDatesDto, allows_individual_dates, validate_timing},
    },
    realtime::{
        STREAM_CONTENT_TYPE,
        event::{AdminTopic, GroupTopic, Notice, publish},
    },
    state::AppState,
};
use axum::{
    body::Body,
    http::header,
    response::{IntoResponse, Response},
};
use chrono::{DateTime, NaiveDate, Utc};
use futures_util::{StreamExt, stream};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::{collections::HashMap, convert::Infallible, net::IpAddr, time::Duration};
use tokio::{sync::mpsc, time::Instant};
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
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    creator_name: Option<String>,
    creator_email: Option<String>,
    takes_course: bool,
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
        let mut rows = sqlx::query!(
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
                      i.created_at, i.updated_at,
                      u.name AS "creator_name?", u.email as "creator_email?: String",
                      m.takes_course as "takes_course!",
                      (
                          m.takes_course
                          OR i.id IN (SELECT item_id FROM pinned_items WHERE user_id = $2)
                      ) as "matches_courses!"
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
            rows.retain(|r| r.matches_courses);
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
            .map(|r| {
                let item_attachments = attachments.remove(&r.id).unwrap_or_default();
                let item_editors = editors.remove(&r.id).unwrap_or_default();
                ItemRow {
                    id: r.id,
                    category: r.category,
                    r#type: r.r#type,
                    title: r.title,
                    subject_id: r.subject_id,
                    course_id: r.course_id,
                    subject_name: r.subject_name,
                    course_name: r.course_name,
                    description: r.description,
                    due_date: r.due_date,
                    due_time_kind: r.due_time_kind,
                    due_slot: r.due_slot,
                    due_time_mins: r.due_time_mins,
                    due_latest_date: r.due_latest_date,
                    individual_in_lessons: r.individual_in_lessons,
                    length_mins: r.length_mins,
                    created_by: r.created_by,
                    editor_note: r.editor_note,
                    solvable: r.solvable,
                    solution: r.solution,
                    created_at: r.created_at,
                    updated_at: r.updated_at,
                    creator_name: r.creator_name,
                    creator_email: r.creator_email,
                    takes_course: r.takes_course,
                }
                .into_dto(
                    item_attachments,
                    item_editors,
                    include_creator_email,
                    generation_configured,
                )
            })
            .collect();

        let has_any_items = if !items.is_empty() || hidden_by_courses > 0 {
            true
        } else {
            sqlx::query_scalar!(
                r#"SELECT EXISTS(SELECT 1 FROM items WHERE tenant_id = $1) AS "exists!""#,
                tenant_id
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
                      i.created_at, i.updated_at,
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
                      ) as "takes_course!"
               FROM items i
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               LEFT JOIN users u ON u.id = i.created_by
               LEFT JOIN users me ON me.id = $3
               JOIN groups g ON g.id = i.tenant_id
               WHERE i.id = $1 AND i.tenant_id = $2"#,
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

    /// Another written exam on the day that some student could have to write
    /// as well. Exams of the very same subject are the duplicate check's.
    async fn find_written_exam_conflict(
        &self,
        tenant_id: Uuid,
        subject_id: Option<Uuid>,
        course_id: Option<Uuid>,
        custom_subject: Option<&str>,
        due_date: DateTime<Utc>,
    ) -> AppResult<Option<Uuid>> {
        let same_day = sqlx::query!(
            r#"SELECT i.id, i.subject_id, i.course_id FROM items i
               JOIN groups g ON g.id = i.tenant_id
               WHERE i.tenant_id = $1
                 AND i.type = 'written_exam'
                 AND (i.due_date AT TIME ZONE g.time_zone)::date = ($2 AT TIME ZONE g.time_zone)::date
                 AND NOT (i.subject_id IS NOT DISTINCT FROM $3
                          AND i.course_id IS NOT DISTINCT FROM $4
                          AND lower(i.custom_subject) IS NOT DISTINCT FROM lower($5))
               ORDER BY i.created_at"#,
            tenant_id,
            due_date,
            subject_id,
            course_id,
            custom_subject
        )
        .fetch_all(&self.db)
        .await?;
        if same_day.is_empty() {
            return Ok(None);
        }

        let lessons = sqlx::query_as!(
            WeeklyLesson,
            r#"SELECT l.day, tl.slot, tl.duration, l.subject_id, l.course_id,
                      CASE WHEN t.has_ab_weeks THEN tl.ab_week END AS "ab_week: AbWeek"
               FROM groups g
               JOIN timetables t
                   ON t.id = timetable_on(g.id, ($2 AT TIME ZONE g.time_zone)::date)
               JOIN timetable_lessons tl ON tl.timetable_id = t.id
               JOIN lessons l ON l.id = tl.lesson_id
               WHERE g.id = $1 AND l.subject_id IS NOT NULL"#,
            tenant_id,
            due_date
        )
        .fetch_all(&self.db)
        .await?;
        let courses = sqlx::query!(
            r#"SELECT id, subject_id FROM courses WHERE tenant_id = $1"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;
        let timetable = GroupTimetable::new(
            lessons,
            courses
                .into_iter()
                .map(|course| (course.id, course.subject_id)),
        );

        let new_exam = ExamAudience::new(subject_id, course_id);
        Ok(same_day
            .into_iter()
            .find(|other| {
                timetable.can_share_a_student(
                    new_exam,
                    ExamAudience::new(other.subject_id, other.course_id),
                )
            })
            .map(|other| other.id))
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

        // Assignments with different types (e.g. homework vs Dalton) are distinct,
        // whereas two exams for the same subject on the same day always warn.
        // When Gemini is configured, semantic duplicate screening refines this:
        // high-confidence non-duplicates override SQL false positives, while
        // high-confidence matches across nearby dates or wording catch misses.
        if !dto.confirm_duplicate {
            let sql_duplicate = sqlx::query_scalar!(
                r#"SELECT i.id FROM items i
                   JOIN groups g ON g.id = i.tenant_id
                   WHERE i.tenant_id = $1
                     AND i.category = $2
                     AND ($2 = 'exam' OR i.type IS NOT DISTINCT FROM $7)
                     AND i.subject_id IS NOT DISTINCT FROM $3
                     AND i.course_id IS NOT DISTINCT FROM $4
                     AND lower(i.custom_subject) IS NOT DISTINCT FROM lower($5)
                     AND (i.due_date AT TIME ZONE g.time_zone)::date = ($6 AT TIME ZONE g.time_zone)::date
                   LIMIT 1"#,
                tenant_id,
                dto.category.as_str(),
                subject.subject_id(),
                subject.course_id(),
                subject.custom_name(),
                due_date,
                dto.r#type.map(ItemType::as_str)
            )
            .fetch_optional(&self.db)
            .await?;

            // Where Gemini may not process the task, only the exact check runs.
            let duplicate_id = if actor.ai_processing_allowed && self.gemini.classifier_configured()
            {
                let candidate_rows = sqlx::query!(
                    r#"SELECT i.id, i.category AS "category: ItemCategory",
                              i.type AS "type: ItemType", i.title,
                              COALESCE(s.name, i.custom_subject) AS "subject_name!",
                              c.name AS "course_name?",
                              COALESCE(i.description, '') AS "description!",
                              i.due_date AS "due_date!"
                       FROM items i
                       LEFT JOIN subjects s ON s.id = i.subject_id
                       LEFT JOIN courses c ON c.id = i.course_id
                       WHERE i.tenant_id = $1
                         AND i.category = $2
                         AND (
                             ($4::uuid IS NOT NULL AND i.id = $4)
                             OR (i.due_date >= $3::timestamptz - interval '14 days'
                                 AND i.due_date <= $3::timestamptz + interval '14 days')
                         )
                       ORDER BY COALESCE(i.id = $4, false) DESC,
                                abs(extract(epoch FROM (i.due_date - $3::timestamptz))) ASC
                       LIMIT 30"#,
                    tenant_id,
                    dto.category.as_str(),
                    due_date,
                    sql_duplicate
                )
                .fetch_all(&self.db)
                .await?;

                let candidates: Vec<CandidateTask> = candidate_rows
                    .into_iter()
                    .map(|r| CandidateTask {
                        id: r.id,
                        category: r.category,
                        item_type: r.r#type,
                        title: r.title,
                        subject_name: r.subject_name,
                        course_name: r.course_name,
                        description: r.description,
                        due_date: r.due_date,
                    })
                    .collect();

                let draft_subject_name = match subject.subject_id() {
                    Some(subject_id) => sqlx::query_scalar!(
                        r#"SELECT name FROM subjects WHERE id = $1"#,
                        subject_id
                    )
                    .fetch_optional(&self.db)
                    .await?
                    .unwrap_or_default(),
                    None => subject.custom_name().unwrap_or_default().to_owned(),
                };
                let draft_course_name = match subject.course_id() {
                    Some(course_id) => {
                        sqlx::query_scalar!(r#"SELECT name FROM courses WHERE id = $1"#, course_id)
                            .fetch_optional(&self.db)
                            .await?
                    }
                    None => None,
                };

                let draft = DraftTask {
                    category: dto.category,
                    item_type: dto.r#type,
                    title: title.as_str(),
                    subject_name: &draft_subject_name,
                    course_name: draft_course_name.as_deref(),
                    description: &description,
                    due_date,
                };

                duplicates::find_duplicate(&self.gemini, &draft, &candidates, sql_duplicate).await
            } else {
                sql_duplicate
            };

            if let Some(duplicate_id) = duplicate_id {
                let duplicate = self
                    .get_item_by_id(tenant_id, actor.user_id, duplicate_id, false)
                    .await?;
                return Err(AppError::DuplicateItem(Box::new(duplicate)));
            }
        }

        if dto.r#type == Some(ItemType::WrittenExam)
            && !dto.confirm_exam_conflict
            && let Some(conflict_id) = self
                .find_written_exam_conflict(
                    tenant_id,
                    subject.subject_id(),
                    subject.course_id(),
                    subject.custom_name(),
                    due_date,
                )
                .await?
        {
            let conflict = self
                .get_item_by_id(tenant_id, actor.user_id, conflict_id, false)
                .await?;
            return Err(AppError::ExamConflict(Box::new(conflict)));
        }

        let mut tx = self.db.begin().await?;

        let (due_time_kind, due_slot, due_time_mins) = match dto.due_time {
            Some(time) => {
                let (kind, slot, mins) = time.to_columns();
                (Some(kind), slot, mins)
            }
            None => (None, None, None),
        };
        let (due_latest_date, individual_in_lessons) = match dto.individual_dates {
            Some(individual) => (Some(individual.latest_date), Some(individual.in_lessons)),
            None => (None, None),
        };

        let row = sqlx::query!(
            r#"INSERT INTO items (
                   category, type, title, subject_id, course_id, custom_subject,
                   description, due_date, due_time_kind, due_slot, due_time_mins,
                   due_latest_date, individual_in_lessons, length_mins,
                   created_by, tenant_id
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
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
            tenant_id
        )
        .fetch_one(&mut *tx)
        .await?;

        attachments::attach(&mut tx, row.id, actor.user_id, attachment_ids).await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:create', $2)"#,
            actor.user_id,
            json!({ "id": row.id, "category": dto.category, "type": dto.r#type })
        )
        .execute(&mut *tx)
        .await?;

        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Tasks),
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
        let subject = match &dto.subject {
            Some(subject) => Some(resolve_subject(&self.db, tenant_id, subject).await?),
            None => None,
        };

        let mut tx = self.db.begin().await?;

        let item = sqlx::query!(
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType",
                      i.created_by AS "created_by?: Uuid",
                      i.due_time_kind, i.due_slot, i.due_time_mins,
                      i.due_latest_date, i.individual_in_lessons, i.length_mins,
                      (COALESCE($3, i.due_date) AT TIME ZONE g.time_zone)::date AS "earliest_date!"
               FROM items i
               JOIN groups g ON g.id = i.tenant_id
               WHERE i.id = $1 AND i.tenant_id = $2 FOR UPDATE OF i"#,
            id,
            tenant_id,
            dto.due_date
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;

        if !actor.may_edit_task(item.created_by) {
            return Err(AppError::forbidden("Not allowed to edit this item."));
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

        let (due_time_kind, due_slot, due_time_mins) = match next_due_time {
            Some(time) => {
                let (kind, slot, mins) = time.to_columns();
                (Some(kind), slot, mins)
            }
            None => (None, None, None),
        };
        let (due_latest_date, individual_in_lessons) = match next_individual_dates {
            Some(individual) => (Some(individual.latest_date), Some(individual.in_lessons)),
            None => (None, None),
        };

        // Fields left out keep their value; a subject replaces all three of
        // its columns, since a custom subject clears the group's and back.
        sqlx::query!(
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
                   updated_at = now()
               WHERE id = $1"#,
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
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO item_editors (item_id, user_id, edited_at)
               VALUES ($1, $2, now())
               ON CONFLICT (item_id, user_id) DO UPDATE SET edited_at = now()"#,
            id,
            actor.user_id,
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:update', $2)"#,
            actor.user_id,
            json!({ "id": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
        tx.commit().await?;

        if item.category == ItemCategory::Assignment && actor.ai_processing_allowed {
            self.solvability.request(tenant_id, id);
        }

        Ok(())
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
        let category = sqlx::query_scalar!(
            r#"SELECT category AS "category: ItemCategory" FROM items WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            item_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        if !is_superadmin {
            let held = attachments::count(&mut *tx, item_id, user_id).await?;
            category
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

        sqlx::query!(
            r#"UPDATE items SET updated_at = now() WHERE id = $1"#,
            item_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:attachment:add', $2)"#,
            user_id,
            json!({ "itemId": item_id, "attachmentId": attachment_id })
        )
        .execute(&mut *tx)
        .await?;

        let attachment = attachments::of_item(&mut tx, &self.cloudinary, item_id, is_superadmin)
            .await?
            .into_iter()
            .find(|attachment| attachment.id == attachment_id)
            .ok_or_else(|| AppError::internal("Attachment vanished within its transaction"))?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
        tx.commit().await?;
        self.conversions.wake();

        if category == ItemCategory::Assignment && ai_processing_allowed {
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
            r#"SELECT created_by AS "created_by?: Uuid", category AS "category: ItemCategory"
               FROM items
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            item_id,
            tenant_id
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

        sqlx::query!(
            r#"UPDATE items SET updated_at = now() WHERE id = $1"#,
            item_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:attachment:remove', $2)"#,
            actor.user_id,
            json!({ "itemId": item_id, "attachmentId": attachment_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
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
        let item = sqlx::query!(
            r#"SELECT id, created_by as "created_by?: Uuid" FROM items WHERE id = $1 AND tenant_id = $2"#,
            id,
            tenant_id
        )
            .fetch_optional(&self.db)
            .await?
            .ok_or_else(|| AppError::not_found("Not found."))?;

        if !actor.may_delete(item.created_by) {
            return Err(AppError::forbidden("Not allowed to delete this item."));
        }

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"DELETE FROM items WHERE id = $1 AND tenant_id = $2"#,
            id,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:delete', $2)"#,
            actor.user_id,
            json!({ "id": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Tasks),
                Notice::admin(AdminTopic::Groups),
            ],
        )
        .await?;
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
        ai_processing_allowed: bool,
    ) -> AppResult<String> {
        // The column keeps '' rather than NULL for "no note", as clients expect.
        let note = note.map_or("", DisplayText::as_str);

        let mut tx = self.db.begin().await?;

        let category = sqlx::query_scalar!(
            r#"UPDATE items SET editor_note = $1, updated_at = now()
               WHERE id = $2 AND tenant_id = $3
               RETURNING category AS "category: ItemCategory""#,
            note,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:note:update', $2)"#,
            user_id,
            json!({ "itemId": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
        tx.commit().await?;

        if category == ItemCategory::Assignment && ai_processing_allowed {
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
               WHERE i.id = $1 AND i.tenant_id = $2"#,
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

        if let Some(existing) = state.solution {
            let (tx, rx) = mpsc::channel(1);
            let _ = tx
                .send(SolutionStreamEvent::Done { solution: existing })
                .await;
            return Ok(ndjson_stream(rx));
        }

        if !state.solvable {
            return Err(AppError::bad_request(
                "This assignment does not contain enough information to solve automatically.",
            ));
        }

        if !self.gemini.generation_configured() {
            return Err(AppError::Upstream {
                code: ErrorCode::GeminiNotConfigured,
                message: "Gemini API key is not configured.",
            });
        }

        // Only cache misses call `gemini-helium`; superadmins are exempt.
        if !is_superadmin && let Err(retry_after) = self.solution_limits.check(user_id, client_ip) {
            return Err(AppError::RateLimited { retry_after });
        }

        let (tx, rx) = mpsc::channel(32);
        let db = self.db.clone();
        let cloudinary = self.cloudinary.clone();
        let gemini = self.gemini.clone();
        let length = state.length;

        tokio::spawn(async move {
            let result = produce_solution_stream(
                &db,
                &cloudinary,
                &gemini,
                SolutionTarget {
                    tenant_id,
                    item_id,
                    user_id,
                    length,
                },
                &tx,
            )
            .await;

            if let Err((code, message)) = result {
                let _ = tx.send(SolutionStreamEvent::Error { code, message }).await;
            }
        });

        Ok(ndjson_stream(rx))
    }
}

/// The solution one member asked for: an assignment at their chosen length.
struct SolutionTarget {
    tenant_id: Uuid,
    item_id: Uuid,
    user_id: Uuid,
    length: SolutionLength,
}

/// When each step before a solution's first word finished, counted from the
/// start of its generation, to see what the member waits for.
#[derive(Default)]
struct SolutionTiming {
    slot_granted: Duration,
    media_loaded: Duration,
    stream_opened: Duration,
    media_files: usize,
}

impl SolutionTiming {
    fn log_first_delta(&self, item_id: Uuid, first_delta: Duration) {
        tracing::info!(
            %item_id,
            media_files = self.media_files,
            slot_granted_ms = self.slot_granted.as_millis(),
            media_loaded_ms = self.media_loaded.as_millis(),
            stream_opened_ms = self.stream_opened.as_millis(),
            first_delta_ms = first_delta.as_millis(),
            "Solution reached its first word"
        );
    }
}

async fn produce_solution_stream(
    db: &PgPool,
    cloudinary: &Cloudinary,
    gemini: &Gemini,
    target: SolutionTarget,
    tx: &mpsc::Sender<SolutionStreamEvent>,
) -> Result<(), (Option<ErrorCode>, String)> {
    let SolutionTarget {
        tenant_id,
        item_id,
        user_id,
        length,
    } = target;
    let started = Instant::now();
    let ctx = solvable::load_task_context(db, tenant_id, item_id)
        .await
        .map_err(|_| (None, "Database error.".to_owned()))?
        .ok_or_else(|| (None, "Item not found.".to_owned()))?;

    let mut timing = SolutionTiming::default();
    let opened = {
        // The attachments are no longer held once the stream has opened.
        let _slot = solution::media_slot(&ctx).await;
        timing.slot_granted = started.elapsed();
        let media = solvable::load_media_blocks(cloudinary, &ctx.attachments).await;
        timing.media_loaded = started.elapsed();
        timing.media_files = media.len();
        let opened = solution::open_stream(gemini, &ctx, media, length).await;
        timing.stream_opened = started.elapsed();
        opened
    };
    let mut deltas = opened.map_err(|err| match err {
        AppError::Upstream { code, message } => (Some(code), message.to_owned()),
        _ => (
            Some(ErrorCode::GeminiUnreachable),
            "Couldn't generate a solution right now.".to_owned(),
        ),
    })?;

    let mut accumulated = String::new();
    let mut char_count = 0usize;

    while let Some(chunk) = deltas.recv().await {
        match chunk {
            Ok(text) => {
                let remaining = solution::MAX_SOLUTION_CHARS.saturating_sub(char_count);
                if remaining == 0 {
                    continue;
                }
                let piece: String = text.chars().take(remaining).collect();
                if char_count == 0 {
                    timing.log_first_delta(item_id, started.elapsed());
                }
                char_count += piece.chars().count();
                accumulated.push_str(&piece);
                // Ignore send errors if the requester disconnected; still finish
                // saving the solution for the group.
                let _ = tx.send(SolutionStreamEvent::Delta { text: piece }).await;
            }
            Err(err) => {
                tracing::warn!(%item_id, "Gemini solution stream interrupted: {err}");
                return Err((
                    Some(ErrorCode::GeminiUnreachable),
                    "Couldn't generate a solution right now.".to_owned(),
                ));
            }
        }
    }

    let cleaned = accumulated.trim().to_owned();
    if cleaned.is_empty() {
        return Err((
            Some(ErrorCode::GeminiUnreachable),
            "Gemini returned an empty solution.".to_owned(),
        ));
    }

    let mut db_tx = db
        .begin()
        .await
        .map_err(|_| (None, "Database error.".to_owned()))?;

    // Another member may have finished the same length first; everybody
    // then keeps the solution that was saved first.
    let stored = sqlx::query_scalar!(
        r#"WITH inserted AS (
               INSERT INTO item_solutions (item_id, length, solution)
               SELECT id, $3, $4 FROM items
               WHERE id = $1 AND tenant_id = $2 AND category = 'assignment'
               ON CONFLICT (item_id, length) DO NOTHING
               RETURNING solution
           )
           SELECT solution AS "solution!" FROM inserted
           UNION ALL
           SELECT sol.solution FROM item_solutions sol
           JOIN items i ON i.id = sol.item_id
           WHERE sol.item_id = $1 AND i.tenant_id = $2 AND sol.length = $3
           LIMIT 1"#,
        item_id,
        tenant_id,
        length as SolutionLength,
        cleaned
    )
    .fetch_optional(&mut *db_tx)
    .await
    .map_err(|_| (None, "Database error.".to_owned()))?
    .ok_or_else(|| (None, "Item not found.".to_owned()))?;

    let _ = sqlx::query!(
        r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:solution:generate', $2)"#,
        user_id,
        json!({ "itemId": item_id, "length": length })
    )
    .execute(&mut *db_tx)
    .await;

    let _ = publish(&mut *db_tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await;
    db_tx
        .commit()
        .await
        .map_err(|_| (None, "Database error.".to_owned()))?;

    let _ = tx
        .send(SolutionStreamEvent::Done { solution: stored })
        .await;
    Ok(())
}

fn ndjson_stream(rx: mpsc::Receiver<SolutionStreamEvent>) -> Response {
    const KEEP_ALIVE: Duration = Duration::from_secs(15);

    let events = stream::unfold(rx, |mut rx| async move {
        let event = rx.recv().await?;
        let mut line = serde_json::to_string(&event).unwrap_or_default();
        line.push('\n');
        Some((Some(line), rx))
    })
    .chain(stream::iter([None]));

    let start = Instant::now() + KEEP_ALIVE;
    let keep_alive = stream::unfold(
        tokio::time::interval_at(start, KEEP_ALIVE),
        |mut ticks| async move {
            ticks.tick().await;
            Some((Some(String::from("\n")), ticks))
        },
    );

    let lines = stream::select(events, keep_alive)
        .take_while(|line| std::future::ready(line.is_some()))
        .filter_map(|line| std::future::ready(line.map(Ok::<_, Infallible>)));

    (
        [
            (header::CONTENT_TYPE, STREAM_CONTENT_TYPE),
            (header::CACHE_CONTROL, "no-store"),
            (header::HeaderName::from_static("x-accel-buffering"), "no"),
        ],
        Body::from_stream(lines),
    )
        .into_response()
}
