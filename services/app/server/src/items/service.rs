use crate::{
    common::{
        cloudinary::Cloudinary,
        names::{CUSTOM_SUBJECT_MAX_CHARS, DisplayName},
        text::DisplayText,
        wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    items::{
        attachments::{self, AttachmentDto},
        dto::{CreateItemDto, ItemDto, ItemListDto, ItemSubjectDto, UpdateItemDto},
        item_type::ItemType,
        policy::ItemActor,
    },
    realtime::event::{AdminTopic, GroupTopic, Notice, publish},
    state::AppState,
};
use chrono::{DateTime, Utc};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

const TITLE_MAX_CHARS: usize = 60;
const DESCRIPTION_MAX_CHARS: usize = 1000;

/// A description as stored: blank text clears it.
fn parse_description(raw: &str) -> AppResult<String> {
    Ok(
        DisplayText::parse_optional(Some(raw), DESCRIPTION_MAX_CHARS, "description")?
            .map(|text| text.as_str().to_owned())
            .unwrap_or_default(),
    )
}

/// A task's subject once it is known to exist in the task's group.
enum ItemSubject {
    Group {
        subject_id: Uuid,
        course_id: Option<Uuid>,
    },
    Custom(DisplayName),
}

impl ItemSubject {
    fn subject_id(&self) -> Option<Uuid> {
        match self {
            Self::Group { subject_id, .. } => Some(*subject_id),
            Self::Custom(_) => None,
        }
    }

    fn course_id(&self) -> Option<Uuid> {
        match self {
            Self::Group { course_id, .. } => *course_id,
            Self::Custom(_) => None,
        }
    }

    fn custom_name(&self) -> Option<&str> {
        match self {
            Self::Group { .. } => None,
            Self::Custom(name) => Some(name.as_str()),
        }
    }
}

#[derive(Default)]
pub struct GetItemsFilter {
    pub item_type: Option<ItemType>,
    pub archived: bool,
    pub subject_id: Option<Uuid>,
    pub hide_checked: bool,
    pub personalized: bool,
}

/// The columns both task queries read.
struct ItemRow {
    id: Uuid,
    r#type: ItemType,
    title: String,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
    subject_name: String,
    course_name: Option<String>,
    description: String,
    due_date: DateTime<Utc>,
    created_by: Option<Uuid>,
    editor_note: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    creator_email: Option<String>,
    takes_course: bool,
}

impl ItemRow {
    fn into_dto(self, attachments: Vec<AttachmentDto>, include_creator_email: bool) -> ItemDto {
        ItemDto {
            id: self.id,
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
            created_by: self.created_by,
            created_by_name: self
                .created_by
                .map(|uid| crate::common::name_generator::generate_user_name(&uid.to_string())),
            created_by_email: self.creator_email.filter(|_| include_creator_email),
            editor_note: self.editor_note,
            created_at: self.created_at,
            updated_at: self.updated_at,
        }
    }
}

pub struct ItemsService {
    db: PgPool,
    cloudinary: Cloudinary,
    conversions: Wakeup,
    asset_sweep: Wakeup,
}

impl ItemsService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            conversions: s.conversions.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    /// Checks a subject reference against the group. A hand-typed name that the
    /// group does offer after all is linked to that subject, so it follows
    /// later renames and course filters like any other task.
    async fn resolve_subject(
        &self,
        tenant_id: Uuid,
        dto: &ItemSubjectDto,
    ) -> AppResult<ItemSubject> {
        match dto {
            ItemSubjectDto::Group {
                subject_id,
                course_id,
            } => {
                let valid = sqlx::query_scalar!(
                    r#"SELECT EXISTS (
                           SELECT 1 FROM subjects s
                           WHERE s.id = $1 AND s.tenant_id = $2
                             AND ($3::uuid IS NULL
                                  OR EXISTS (SELECT 1 FROM courses c WHERE c.id = $3 AND c.subject_id = s.id))
                       ) AS "valid!""#,
                    subject_id,
                    tenant_id,
                    *course_id
                )
                .fetch_one(&self.db)
                .await?;

                if !valid {
                    return Err(AppError::bad_request(
                        "The subject or course does not belong to this group.",
                    ));
                }

                Ok(ItemSubject::Group {
                    subject_id: *subject_id,
                    course_id: *course_id,
                })
            }
            ItemSubjectDto::Custom { custom_name } => {
                let name = DisplayName::parse(custom_name, CUSTOM_SUBJECT_MAX_CHARS, "subject")?;

                let offered = sqlx::query_scalar!(
                    r#"SELECT id FROM subjects WHERE tenant_id = $1 AND lower(name) = lower($2)"#,
                    tenant_id,
                    name.as_str()
                )
                .fetch_optional(&self.db)
                .await?;

                Ok(match offered {
                    Some(subject_id) => ItemSubject::Group {
                        subject_id,
                        course_id: None,
                    },
                    None => ItemSubject::Custom(name),
                })
            }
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
        // after their due day, and by default once past due when they belong
        // to a course the member does not take, since nobody expects them to
        // tick those off. The member's task settings can change both.
        let mut rows = sqlx::query!(
            r#"SELECT i.id, i.type AS "type: ItemType", i.title, i.subject_id, i.course_id,
                      COALESCE(s.name, i.custom_subject) as "subject_name!", c.name as "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date,
                      i.created_by as "created_by?: Uuid", COALESCE(i.editor_note, '') AS "editor_note!",
                      i.created_at, i.updated_at,
                      u.email as "creator_email?: String",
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
                               AND COALESCE((me.preferences->'tasks'->>'archiveOtherCoursesPastDue')::boolean, true)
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
                 AND ($3::text IS NULL OR i.type = $3)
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
               ORDER BY i.due_date ASC"#,
            tenant_id,
            user_id,
            f.item_type.map(ItemType::as_str),
            f.archived,
            f.hide_checked,
            f.subject_id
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
        let mut attachments =
            attachments::of_items(&mut *self.db.acquire().await?, &self.cloudinary, &item_ids)
                .await?;

        let items = rows
            .into_iter()
            .map(|r| {
                let item_attachments = attachments.remove(&r.id).unwrap_or_default();
                ItemRow {
                    id: r.id,
                    r#type: r.r#type,
                    title: r.title,
                    subject_id: r.subject_id,
                    course_id: r.course_id,
                    subject_name: r.subject_name,
                    course_name: r.course_name,
                    description: r.description,
                    due_date: r.due_date,
                    created_by: r.created_by,
                    editor_note: r.editor_note,
                    created_at: r.created_at,
                    updated_at: r.updated_at,
                    creator_email: r.creator_email,
                    takes_course: r.takes_course,
                }
                .into_dto(item_attachments, include_creator_email)
            })
            .collect();

        Ok(ItemListDto {
            items,
            hidden_by_courses,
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
            r#"SELECT i.id, i.type AS "type: ItemType", i.title, i.subject_id, i.course_id,
                      COALESCE(s.name, i.custom_subject) as "subject_name!", c.name as "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date AS "due_date!",
                      i.created_by AS "created_by?: Uuid", COALESCE(i.editor_note, '') AS "editor_note!",
                      i.created_at, i.updated_at,
                      u.email as "creator_email?: String",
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
               WHERE i.id = $1 AND i.tenant_id = $2"#,
            id,
            tenant_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let item_attachments =
            attachments::of_item(&mut *self.db.acquire().await?, &self.cloudinary, row.id).await?;
        Ok(row.into_dto(item_attachments, include_creator_email))
    }

    pub async fn create_item(
        &self,
        tenant_id: Uuid,
        actor: ItemActor,
        dto: &CreateItemDto,
    ) -> AppResult<Uuid> {
        let title = DisplayName::parse(&dto.title, TITLE_MAX_CHARS, "title")?;
        let description = parse_description(dto.description.as_deref().unwrap_or(""))?;
        let due_date = dto.due_date;

        let attachment_ids = dto.attachment_ids.as_slice();
        if !attachment_ids.is_empty() && !actor.can_attach_files {
            return Err(AppError::forbidden("Insufficient permissions."));
        }
        // Every attachment of a new task is the creator's own.
        dto.r#type
            .attachment_quota()
            .ensure_room_for(attachment_ids.len(), 0, 0)?;

        // Only groups that enabled Dalton may create items of this type.
        if dto.r#type == ItemType::Dalton {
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
        }

        let subject = self.resolve_subject(tenant_id, &dto.subject).await?;

        if !dto.confirm_duplicate {
            let duplicate = sqlx::query_scalar!(
                r#"SELECT i.id FROM items i
                   JOIN groups g ON g.id = i.tenant_id
                   WHERE i.tenant_id = $1
                     AND i.type = $2
                     AND i.subject_id IS NOT DISTINCT FROM $3
                     AND i.course_id IS NOT DISTINCT FROM $4
                     AND lower(i.custom_subject) IS NOT DISTINCT FROM lower($5)
                     AND (i.due_date AT TIME ZONE g.time_zone)::date = ($6 AT TIME ZONE g.time_zone)::date
                   LIMIT 1"#,
                tenant_id,
                dto.r#type.as_str(),
                subject.subject_id(),
                subject.course_id(),
                subject.custom_name(),
                due_date
            )
            .fetch_optional(&self.db)
            .await?;

            if let Some(duplicate_id) = duplicate {
                let duplicate = self
                    .get_item_by_id(tenant_id, actor.user_id, duplicate_id, false)
                    .await?;
                return Err(AppError::DuplicateItem(Box::new(duplicate)));
            }
        }

        let mut tx = self.db.begin().await?;

        let row = sqlx::query!(
            r#"INSERT INTO items (type, title, subject_id, course_id, custom_subject, description, due_date, created_by, tenant_id)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id"#,
            dto.r#type.as_str(), title.as_str(),
            subject.subject_id(), subject.course_id(), subject.custom_name(),
            description,
            due_date,
            actor.user_id, tenant_id
        )
            .fetch_one(&mut *tx)
            .await?;

        attachments::attach(&mut tx, row.id, actor.user_id, attachment_ids).await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:create', $2)"#,
            actor.user_id,
            json!({ "id": row.id, "type": dto.r#type })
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

        Ok(row.id)
    }

    pub async fn update_item(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        actor: ItemActor,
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
            Some(subject) => Some(self.resolve_subject(tenant_id, subject).await?),
            None => None,
        };

        let mut tx = self.db.begin().await?;

        let item = sqlx::query!(
            r#"SELECT id, created_by as "created_by?: Uuid" FROM items
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Not found."))?;

        if !actor.may_edit(item.created_by) {
            return Err(AppError::forbidden("Not allowed to edit this item."));
        }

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

        Ok(())
    }

    pub async fn add_attachment(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
        asset_id: Uuid,
    ) -> AppResult<AttachmentDto> {
        let mut tx = self.db.begin().await?;

        // The row lock serialises concurrent uploads, so parallel requests
        // cannot each see room for one more attachment and overshoot the quota.
        let item_type = sqlx::query_scalar!(
            r#"SELECT type AS "type: ItemType" FROM items WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            item_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let held = attachments::count(&mut *tx, item_id, user_id).await?;
        item_type
            .attachment_quota()
            .ensure_room_for(1, held.own, held.total)?;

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

        let attachment = attachments::of_item(&mut tx, &self.cloudinary, item_id)
            .await?
            .into_iter()
            .find(|attachment| attachment.id == attachment_id)
            .ok_or_else(|| AppError::internal("Attachment vanished within its transaction"))?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
        tx.commit().await?;
        self.conversions.wake();

        Ok(attachment)
    }

    pub async fn remove_attachment(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        actor: ItemActor,
        attachment_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let item_creator = sqlx::query_scalar!(
            r#"SELECT created_by AS "created_by?: Uuid" FROM items
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            item_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let attachment_creator = attachments::creator_of(&mut *tx, item_id, attachment_id).await?;
        if !actor.may_remove_attachment(item_creator, attachment_creator) {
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

        Ok(())
    }

    pub async fn delete_item(&self, tenant_id: Uuid, id: Uuid, actor: ItemActor) -> AppResult<()> {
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
    ) -> AppResult<String> {
        // The column keeps '' rather than NULL for "no note", as clients expect.
        let note = note.map_or("", DisplayText::as_str);

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE items SET editor_note = $1, updated_at = now()
               WHERE id = $2 AND tenant_id = $3
               RETURNING id"#,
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

        Ok(note.to_owned())
    }
}
