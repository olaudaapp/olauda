use super::{
    attachments::{self, NOTE_ATTACHMENT_QUOTA},
    dto::{CreateNoteDto, NoteDto, NoteLessonDto, NoteListDto, NoteSummaryDto, UpdateNoteDto},
    lesson_link::is_plausible_lesson_date,
};
use crate::{
    common::{
        cloudinary::Cloudinary, content_actor::ContentActor, group_type::CourseType,
        name_generator::generate_user_name, names::DisplayName, text::DisplayText, wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    items::{
        attachments::AttachmentDto,
        subject::{ResolvedSubject, resolve_subject},
    },
    realtime::event::{GroupTopic, Notice, publish},
    state::AppState,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde_json::json;
use sqlx::PgPool;
use std::collections::HashMap;
use uuid::Uuid;

pub(crate) const TITLE_MAX_CHARS: usize = 80;
pub(crate) const TOPIC_MAX_CHARS: usize = 40;
pub(super) const CONTENT_MAX_CHARS: usize = 10_000;
/// Enough for two lines of a list, which cuts it off before.
const EXCERPT_CHARS: i32 = 200;

fn parse_title(raw: &str) -> AppResult<DisplayName> {
    DisplayName::parse(raw, TITLE_MAX_CHARS, "title")
}

/// A topic as stored: blank text means none.
fn parse_topic(raw: &str) -> AppResult<Option<DisplayName>> {
    if raw.trim().is_empty() {
        return Ok(None);
    }
    DisplayName::parse(raw, TOPIC_MAX_CHARS, "topic").map(Some)
}

/// The text as stored: blank text clears it.
fn parse_content(raw: &str) -> AppResult<String> {
    Ok(
        DisplayText::parse_optional(Some(raw), CONTENT_MAX_CHARS, "content")?
            .map(|text| text.as_str().to_owned())
            .unwrap_or_default(),
    )
}

/// The columns a single note is read with.
struct NoteRow {
    id: Uuid,
    title: String,
    topic: Option<String>,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
    subject_name: String,
    course_name: Option<String>,
    course_type: Option<CourseType>,
    takes_course: bool,
    content: String,
    lesson_id: Option<Uuid>,
    lesson_date: Option<NaiveDate>,
    created_by: Option<Uuid>,
    creator_email: Option<String>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl NoteRow {
    fn into_dto(self, attachments: Vec<AttachmentDto>, include_creator_email: bool) -> NoteDto {
        NoteDto {
            id: self.id,
            title: self.title,
            topic: self.topic,
            subject_id: self.subject_id,
            course_id: self.course_id,
            subject_name: self.subject_name,
            course_name: self.course_name,
            course_type: self.course_type,
            takes_course: self.takes_course,
            content: self.content,
            attachments,
            lesson_id: self.lesson_id,
            lesson_date: self.lesson_date,
            created_by: self.created_by,
            created_by_name: self
                .created_by
                .map(|uid| generate_user_name(&uid.to_string())),
            created_by_email: self.creator_email.filter(|_| include_creator_email),
            created_at: self.created_at,
            updated_at: self.updated_at,
        }
    }
}

pub struct NotesService {
    db: PgPool,
    cloudinary: Cloudinary,
    conversions: Wakeup,
    asset_sweep: Wakeup,
}

impl NotesService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            conversions: s.conversions.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    /// The full texts of the group's notes that hold at least one of the
    /// lowercase `words`, which lists leave out.
    pub async fn texts_containing(
        &self,
        tenant_id: Uuid,
        words: &[String],
    ) -> AppResult<HashMap<Uuid, String>> {
        let rows = sqlx::query!(
            r#"SELECT n.id, n.content
               FROM notes n
               WHERE n.tenant_id = $1
                 AND EXISTS (
                     SELECT 1 FROM unnest($2::text[]) AS word
                     WHERE position(word IN lower(n.content)) > 0
                 )"#,
            tenant_id,
            words
        )
        .fetch_all(&self.db)
        .await?;
        Ok(rows.into_iter().map(|row| (row.id, row.content)).collect())
    }

    /// The group's notes, the latest lesson first.
    pub async fn get_notes(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        personalized: bool,
    ) -> AppResult<NoteListDto> {
        // A note for one course is for its members: another course of the
        // subject has its own teacher and order of topics, also at the same
        // level. A note for the whole subject is for everybody taking any of
        // its courses. An Abitur group's courses of one level do cover the same
        // ground, so a member can still look into the others at theirs.
        let mut rows = sqlx::query!(
            r#"SELECT n.id, n.title, n.topic, n.subject_id, n.course_id,
                      COALESCE(s.name, n.custom_subject) AS "subject_name!",
                      c.name AS "course_name?", c.course_type AS "course_type?: CourseType",
                      left(n.content, $3) AS "excerpt!",
                      (SELECT count(*) FROM note_attachments na WHERE na.note_id = n.id) AS "attachment_count!",
                      n.lesson_id, n.lesson_date, n.created_by AS "created_by?: Uuid",
                      n.created_at, n.updated_at,
                      (
                          n.subject_id IS NULL
                          OR s.category = 'core'
                          OR NOT EXISTS (SELECT 1 FROM courses sc WHERE sc.subject_id = n.subject_id)
                          OR EXISTS (
                              SELECT 1 FROM user_courses uc
                              WHERE uc.user_id = $2
                                AND uc.subject_id = n.subject_id
                                AND (n.course_id IS NULL OR uc.course_id = n.course_id)
                          )
                      ) AS "takes_course!",
                      (
                          g.group_type = 'abitur'
                          AND EXISTS (
                              SELECT 1 FROM user_courses uc
                              JOIN courses taken ON taken.id = uc.course_id
                              WHERE uc.user_id = $2
                                AND uc.subject_id = n.subject_id
                                AND taken.course_type = c.course_type
                          )
                      ) AS "takes_level!"
               FROM notes n
               JOIN groups g ON g.id = n.tenant_id
               LEFT JOIN subjects s ON s.id = n.subject_id
               LEFT JOIN courses c ON c.id = n.course_id
               WHERE n.tenant_id = $1
               ORDER BY COALESCE(n.lesson_date, (n.created_at AT TIME ZONE g.time_zone)::date) DESC,
                        n.created_at DESC"#,
            tenant_id,
            user_id,
            EXCERPT_CHARS
        )
        .fetch_all(&self.db)
        .await?;

        // Filtering here instead of in SQL lets one query also tell how many
        // notes the member's course selection hid.
        let row_count = rows.len();
        if personalized {
            rows.retain(|row| row.takes_course || row.takes_level);
        }
        let hidden_by_courses = row_count - rows.len();

        let note_ids: Vec<Uuid> = rows.iter().map(|row| row.id).collect();
        let mut covers =
            attachments::covers_of(&mut *self.db.acquire().await?, &self.cloudinary, &note_ids)
                .await?;

        let notes = rows
            .into_iter()
            .map(|row| NoteSummaryDto {
                cover: covers.remove(&row.id),
                id: row.id,
                title: row.title,
                topic: row.topic,
                subject_id: row.subject_id,
                course_id: row.course_id,
                subject_name: row.subject_name,
                course_name: row.course_name,
                course_type: row.course_type,
                takes_course: row.takes_course,
                excerpt: row.excerpt,
                attachment_count: u32::try_from(row.attachment_count).unwrap_or(u32::MAX),
                lesson_id: row.lesson_id,
                lesson_date: row.lesson_date,
                created_by: row.created_by,
                created_by_name: row
                    .created_by
                    .map(|uid| generate_user_name(&uid.to_string())),
                created_at: row.created_at,
                updated_at: row.updated_at,
            })
            .collect();

        Ok(NoteListDto {
            notes,
            hidden_by_courses,
        })
    }

    pub async fn get_note(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        include_creator_email: bool,
    ) -> AppResult<NoteDto> {
        let row = sqlx::query_as!(
            NoteRow,
            r#"SELECT n.id AS "id!", n.title AS "title!", n.topic, n.subject_id, n.course_id,
                      COALESCE(s.name, n.custom_subject) AS "subject_name!",
                      c.name AS "course_name?", c.course_type AS "course_type?: CourseType",
                      n.content AS "content!", n.lesson_id, n.lesson_date,
                      n.created_by AS "created_by?: Uuid", u.email AS "creator_email?: String",
                      n.created_at AS "created_at!", n.updated_at AS "updated_at!",
                      (
                          n.subject_id IS NULL
                          OR s.category = 'core'
                          OR NOT EXISTS (SELECT 1 FROM courses sc WHERE sc.subject_id = n.subject_id)
                          OR EXISTS (
                              SELECT 1 FROM user_courses uc
                              WHERE uc.user_id = $3
                                AND uc.subject_id = n.subject_id
                                AND (n.course_id IS NULL OR uc.course_id = n.course_id)
                          )
                      ) AS "takes_course!"
               FROM notes n
               LEFT JOIN subjects s ON s.id = n.subject_id
               LEFT JOIN courses c ON c.id = n.course_id
               LEFT JOIN users u ON u.id = n.created_by
               WHERE n.id = $1 AND n.tenant_id = $2"#,
            id,
            tenant_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        let note_attachments = attachments::of_note(
            &mut *self.db.acquire().await?,
            &self.cloudinary,
            row.id,
            include_creator_email,
        )
        .await?;
        Ok(row.into_dto(note_attachments, include_creator_email))
    }

    /// Checks that the lesson is one of the group's own, with a subject, and
    /// that it can have taken place on the date. Superadmins may link lessons
    /// outside the regular date window.
    async fn ensure_lesson(
        &self,
        tenant_id: Uuid,
        lesson: NoteLessonDto,
        is_superadmin: bool,
    ) -> AppResult<()> {
        if !is_superadmin && !is_plausible_lesson_date(lesson.date, Utc::now().date_naive()) {
            return Err(AppError::bad_request(
                "The lesson cannot take place on this date.",
            ));
        }

        let exists = sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM schedules
                   WHERE id = $1 AND tenant_id = $2 AND NOT is_dalton
               ) AS "exists!""#,
            lesson.lesson_id,
            tenant_id
        )
        .fetch_one(&self.db)
        .await?;

        if !exists {
            return Err(AppError::bad_request(
                "The lesson does not belong to this group.",
            ));
        }
        Ok(())
    }

    pub async fn create_note(
        &self,
        tenant_id: Uuid,
        actor: ContentActor,
        dto: &CreateNoteDto,
    ) -> AppResult<Uuid> {
        let title = parse_title(&dto.title)?;
        let topic = parse_topic(dto.topic.as_deref().unwrap_or(""))?;
        let content = parse_content(dto.content.as_deref().unwrap_or(""))?;

        let attachment_ids = dto.attachment_ids.as_slice();
        // Every attachment of a new note is the creator's own. Superadmins are
        // exempt from per-note attachment caps.
        if !actor.is_superadmin {
            NOTE_ATTACHMENT_QUOTA.ensure_room_for(attachment_ids.len(), 0, 0)?;
        }

        let subject = resolve_subject(&self.db, tenant_id, &dto.subject).await?;
        if let Some(lesson) = dto.lesson {
            self.ensure_lesson(tenant_id, lesson, actor.is_superadmin)
                .await?;
        }

        let mut tx = self.db.begin().await?;

        let id = sqlx::query_scalar!(
            r#"INSERT INTO notes (tenant_id, subject_id, course_id, custom_subject, topic, title,
                                  content, lesson_id, lesson_date, created_by)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
               RETURNING id"#,
            tenant_id,
            subject.subject_id(),
            subject.course_id(),
            subject.custom_name(),
            topic.as_ref().map(DisplayName::as_str),
            title.as_str(),
            content,
            dto.lesson.map(|lesson| lesson.lesson_id),
            dto.lesson.map(|lesson| lesson.date),
            actor.user_id
        )
        .fetch_one(&mut *tx)
        .await?;

        attachments::attach(&mut tx, id, actor.user_id, attachment_ids).await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:create', $2)"#,
            actor.user_id,
            json!({ "id": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Notes)]).await?;
        tx.commit().await?;
        if !attachment_ids.is_empty() {
            self.conversions.wake();
        }

        Ok(id)
    }

    pub async fn update_note(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        actor: ContentActor,
        dto: &UpdateNoteDto,
    ) -> AppResult<()> {
        let title = dto.title.as_deref().map(parse_title).transpose()?;
        let topic = dto.topic.as_deref().map(parse_topic).transpose()?;
        let content = dto.content.as_deref().map(parse_content).transpose()?;
        let subject: Option<ResolvedSubject> = match &dto.subject {
            Some(subject) => Some(resolve_subject(&self.db, tenant_id, subject).await?),
            None => None,
        };
        if let Some(Some(lesson)) = dto.lesson {
            self.ensure_lesson(tenant_id, lesson, actor.is_superadmin)
                .await?;
        }

        let mut tx = self.db.begin().await?;

        let creator = sqlx::query_scalar!(
            r#"SELECT created_by AS "created_by?: Uuid" FROM notes
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        if !actor.may_edit_note(creator) {
            return Err(AppError::forbidden("Not allowed to edit this note."));
        }

        // A subject replaces all three of its columns, since a custom subject
        // clears the group's and back; a topic or lesson given replaces the
        // current one, also with none.
        let lesson = dto.lesson.flatten();
        sqlx::query!(
            r#"UPDATE notes
               SET title = COALESCE($2, title),
                   subject_id = CASE WHEN $3 THEN $4 ELSE subject_id END,
                   course_id = CASE WHEN $3 THEN $5 ELSE course_id END,
                   custom_subject = CASE WHEN $3 THEN $6 ELSE custom_subject END,
                   topic = CASE WHEN $7 THEN $8 ELSE topic END,
                   content = COALESCE($9, content),
                   lesson_id = CASE WHEN $10 THEN $11 ELSE lesson_id END,
                   lesson_date = CASE WHEN $10 THEN $12 ELSE lesson_date END
               WHERE id = $1"#,
            id,
            title.as_ref().map(DisplayName::as_str),
            subject.is_some(),
            subject.as_ref().and_then(ResolvedSubject::subject_id),
            subject.as_ref().and_then(ResolvedSubject::course_id),
            subject.as_ref().and_then(ResolvedSubject::custom_name),
            topic.is_some(),
            topic
                .as_ref()
                .and_then(|t| t.as_ref().map(DisplayName::as_str)),
            content,
            dto.lesson.is_some(),
            lesson.map(|lesson| lesson.lesson_id),
            lesson.map(|lesson| lesson.date),
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:update', $2)"#,
            actor.user_id,
            json!({ "id": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Notes)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_note(
        &self,
        tenant_id: Uuid,
        id: Uuid,
        actor: ContentActor,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let creator = sqlx::query_scalar!(
            r#"SELECT created_by AS "created_by?: Uuid" FROM notes
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        if !actor.may_delete(creator) {
            return Err(AppError::forbidden("Not allowed to delete this note."));
        }

        sqlx::query!(r#"DELETE FROM notes WHERE id = $1"#, id)
            .execute(&mut *tx)
            .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:delete', $2)"#,
            actor.user_id,
            json!({ "id": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Notes)]).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    pub async fn add_attachment(
        &self,
        tenant_id: Uuid,
        note_id: Uuid,
        user_id: Uuid,
        is_superadmin: bool,
        asset_id: Uuid,
    ) -> AppResult<AttachmentDto> {
        let mut tx = self.db.begin().await?;

        // The row lock serialises concurrent uploads, so parallel requests
        // cannot each see room for one more attachment and overshoot the quota.
        sqlx::query_scalar!(
            r#"SELECT id FROM notes WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            note_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        if !is_superadmin {
            let held = attachments::count(&mut *tx, note_id, user_id).await?;
            NOTE_ATTACHMENT_QUOTA.ensure_room_for(1, held.own, held.total)?;
        }

        let [attachment_id] =
            attachments::attach(&mut tx, note_id, user_id, &[asset_id]).await?[..]
        else {
            return Err(AppError::internal(
                "Attaching one upload yielded another count",
            ));
        };

        sqlx::query!(
            r#"UPDATE notes SET updated_at = now() WHERE id = $1"#,
            note_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:attachment:add', $2)"#,
            user_id,
            json!({ "noteId": note_id, "attachmentId": attachment_id })
        )
        .execute(&mut *tx)
        .await?;

        let attachment = attachments::of_note(&mut tx, &self.cloudinary, note_id, is_superadmin)
            .await?
            .into_iter()
            .find(|attachment| attachment.id == attachment_id)
            .ok_or_else(|| AppError::internal("Attachment vanished within its transaction"))?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Notes)]).await?;
        tx.commit().await?;
        self.conversions.wake();

        Ok(attachment)
    }

    pub async fn remove_attachment(
        &self,
        tenant_id: Uuid,
        note_id: Uuid,
        actor: ContentActor,
        attachment_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let note_creator = sqlx::query_scalar!(
            r#"SELECT created_by AS "created_by?: Uuid" FROM notes
               WHERE id = $1 AND tenant_id = $2 FOR UPDATE"#,
            note_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        let uploader = attachments::creator_of(&mut *tx, note_id, attachment_id).await?;
        if !actor.may_remove_attachment(note_creator, uploader) {
            return Err(AppError::forbidden(
                "Not allowed to delete this attachment.",
            ));
        }

        attachments::detach(&mut tx, note_id, attachment_id).await?;

        sqlx::query!(
            r#"UPDATE notes SET updated_at = now() WHERE id = $1"#,
            note_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:attachment:remove', $2)"#,
            actor.user_id,
            json!({ "noteId": note_id, "attachmentId": attachment_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Notes)]).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blank_topics_mean_none() {
        assert!(parse_topic("").unwrap().is_none());
        assert!(parse_topic("   ").unwrap().is_none());
        assert_eq!(
            parse_topic(" Analysis ").unwrap().unwrap().as_str(),
            "Analysis"
        );
    }

    #[test]
    fn topics_are_short_single_line_names() {
        assert!(parse_topic(&"a".repeat(TOPIC_MAX_CHARS)).is_ok());
        assert!(parse_topic(&"a".repeat(TOPIC_MAX_CHARS + 1)).is_err());
        assert!(parse_topic("Lyrik\nEpik").is_err());
    }

    #[test]
    fn blank_content_is_stored_empty() {
        assert_eq!(parse_content("  \n ").unwrap(), "");
        assert_eq!(parse_content(" Satz 1\nSatz 2 ").unwrap(), "Satz 1\nSatz 2");
    }
}
