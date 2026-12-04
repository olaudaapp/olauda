use super::dto::{ReportDto, ReportedTaskDto};
use crate::{
    assets::{dto::FileDto, stored_file},
    common::{client::ClientInfo, cloudinary::Cloudinary, text::DisplayText, wakeup::Wakeup},
    error::{AppError, AppResult},
    items::category::{ItemCategory, ItemType},
    realtime::event::{AdminTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use serde_json::json;
use sqlx::{PgConnection, PgPool, types::Json};
use std::collections::HashMap;
use uuid::Uuid;

pub const REASON_MAX_CHARS: usize = 5000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ReportType {
    Task,
    Note,
    Media,
}

impl ReportType {
    fn as_str(self) -> &'static str {
        match self {
            ReportType::Task => "task",
            ReportType::Note => "note",
            ReportType::Media => "media",
        }
    }
}

pub struct ReportsService {
    db: PgPool,
    cloudinary: Cloudinary,
    asset_sweep: Wakeup,
}

impl ReportsService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    pub async fn report_task(
        &self,
        tenant_id: Uuid,
        reporter_id: Uuid,
        reporter_email: &str,
        item_id: Uuid,
        reason: Option<&DisplayText>,
    ) -> AppResult<()> {
        let item = sqlx::query!(
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType", i.title,
                      COALESCE(s.name, i.custom_subject) AS "subject_name!", c.name AS "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date,
                      COALESCE(i.editor_note, '') AS "editor_note!", i.tenant_id,
                      u.email AS "creator_email?: String"
               FROM items i
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               LEFT JOIN users u ON u.id = i.created_by
               WHERE i.id = $1 AND i.tenant_id = $2"#,
            item_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        // A snapshot, so the report still shows what was reported after the
        // task is gone.
        let details = ReportedTaskDto {
            item_id: item.id,
            item_title: item.title,
            item_category: Some(item.category),
            item_type: item.r#type,
            item_subject: item.subject_name,
            item_course: item.course_name,
            item_description: item.description,
            item_due_date: Some(item.due_date),
            item_editor_note: item.editor_note,
            item_tenant_id: Some(item.tenant_id),
            creator_email: item.creator_email,
        };

        let mut tx = self.db.begin().await?;

        let report_id = Self::insert(
            &mut tx,
            ReportType::Task,
            false,
            reason.map(DisplayText::as_str),
            Some(reporter_id),
            Some(reporter_email),
            details,
        )
        .await?;

        // The files stay until the report is dealt with, even if the task
        // goes first.
        sqlx::query!(
            r#"INSERT INTO report_attachments (report_id, asset_id, position)
               SELECT $1, asset_id,
                      (row_number() OVER (ORDER BY created_at, id) - 1)::smallint
               FROM item_attachments WHERE item_id = $2"#,
            report_id,
            item.id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'item:report', $2)"#,
            reporter_id,
            json!({ "itemId": item.id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// A note's snapshot uses the task's fields: its text stands in the
    /// description, and it has neither type nor date.
    pub async fn report_note(
        &self,
        tenant_id: Uuid,
        reporter_id: Uuid,
        reporter_email: &str,
        note_id: Uuid,
        reason: Option<&DisplayText>,
    ) -> AppResult<()> {
        let note = sqlx::query!(
            r#"SELECT n.id, n.title, COALESCE(s.name, n.custom_subject) AS "subject_name!",
                      c.name AS "course_name?", n.content, n.tenant_id,
                      u.email AS "creator_email?: String"
               FROM notes n
               LEFT JOIN subjects s ON s.id = n.subject_id
               LEFT JOIN courses c ON c.id = n.course_id
               LEFT JOIN users u ON u.id = n.created_by
               WHERE n.id = $1 AND n.tenant_id = $2"#,
            note_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        let details = ReportedTaskDto {
            item_id: note.id,
            item_title: note.title,
            item_category: None,
            item_type: None,
            item_subject: note.subject_name,
            item_course: note.course_name,
            item_description: note.content,
            item_due_date: None,
            item_editor_note: String::new(),
            item_tenant_id: Some(note.tenant_id),
            creator_email: note.creator_email,
        };

        let mut tx = self.db.begin().await?;

        let report_id = Self::insert(
            &mut tx,
            ReportType::Note,
            false,
            reason.map(DisplayText::as_str),
            Some(reporter_id),
            Some(reporter_email),
            details,
        )
        .await?;

        // The files stay until the report is dealt with, even if the note
        // goes first.
        sqlx::query!(
            r#"INSERT INTO report_attachments (report_id, asset_id, position)
               SELECT $1, asset_id,
                      (row_number() OVER (ORDER BY created_at, id) - 1)::smallint
               FROM note_attachments WHERE note_id = $2"#,
            report_id,
            note.id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, 'note:report', $2)"#,
            reporter_id,
            json!({ "noteId": note.id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Files an automatic moderation report for an uploaded asset that scored
    /// in the borderline policy range. Pins the asset so superadmins can
    /// review it even if it is never attached or is deleted first.
    pub async fn report_automatic_media(
        &self,
        asset_id: Uuid,
        tenant_id: Option<Uuid>,
        uploader_id: Uuid,
        file_name: Option<&str>,
        policy_probability: f64,
    ) -> AppResult<()> {
        let creator_email =
            sqlx::query_scalar!(r#"SELECT email FROM users WHERE id = $1"#, uploader_id)
                .fetch_optional(&self.db)
                .await?;

        let details = ReportedTaskDto {
            item_id: asset_id,
            item_title: file_name.unwrap_or_default().to_owned(),
            item_category: None,
            item_type: None,
            item_subject: String::new(),
            item_course: None,
            item_description: String::new(),
            item_due_date: None,
            item_editor_note: String::new(),
            item_tenant_id: tenant_id,
            creator_email,
        };

        let reason = format!(
            "Automatic media review flagged this upload ({:.0}% policy risk).",
            (policy_probability.clamp(0.0, 1.0)) * 100.0
        );

        let mut tx = self.db.begin().await?;

        let report_id = Self::insert(
            &mut tx,
            ReportType::Media,
            true,
            Some(&reason),
            None,
            None,
            details,
        )
        .await?;

        sqlx::query!(
            r#"INSERT INTO report_attachments (report_id, asset_id, position)
               VALUES ($1, $2, 0)"#,
            report_id,
            asset_id
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn list(&self) -> AppResult<Vec<ReportDto>> {
        let mut conn = self.db.acquire().await?;
        let rows = sqlx::query!(
            r#"SELECT r.id, r.report_type, r.automatic, r.reason, r.reporter_id AS "reported_by", r.reporter_email,
                      r.reported_at, r.details AS "task: Json<ReportedTaskDto>",
                      CASE r.report_type
                          WHEN 'note' THEN NOT EXISTS (
                              SELECT 1 FROM notes WHERE id = (r.details->>'itemId')::uuid
                          )
                          WHEN 'media' THEN NOT EXISTS (
                              SELECT 1 FROM assets WHERE id = (r.details->>'itemId')::uuid
                          )
                          ELSE NOT EXISTS (
                              SELECT 1 FROM items WHERE id = (r.details->>'itemId')::uuid
                          )
                      END AS "content_deleted!"
               FROM reports r
               ORDER BY r.reported_at DESC"#
        )
        .fetch_all(&mut *conn)
        .await?;

        let report_ids: Vec<Uuid> = rows.iter().map(|r| r.id).collect();
        let pinned = sqlx::query!(
            r#"SELECT report_id, asset_id FROM report_attachments
               WHERE report_id = ANY($1)
               ORDER BY report_id, position"#,
            &report_ids
        )
        .fetch_all(&mut *conn)
        .await?;
        let asset_ids: Vec<Uuid> = pinned.iter().map(|p| p.asset_id).collect();
        let files = stored_file::load(&mut *conn, &asset_ids).await?;

        let mut attachments: HashMap<Uuid, Vec<FileDto>> = HashMap::new();
        for pin in pinned {
            if let Some(file) = files.get(&pin.asset_id) {
                attachments
                    .entry(pin.report_id)
                    .or_default()
                    .push(file.to_dto(&self.cloudinary));
            }
        }

        Ok(rows
            .into_iter()
            .map(|r| ReportDto {
                item_attachments: attachments.remove(&r.id).unwrap_or_default(),
                id: r.id,
                report_type: r.report_type,
                automatic: r.automatic,
                reason: r.reason,
                reported_by: r.reported_by,
                reporter_email: r.reporter_email,
                reported_at: r.reported_at,
                task: r.task.0,
                content_deleted: r.content_deleted,
            })
            .collect())
    }

    pub async fn delete(
        &self,
        report_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let res = sqlx::query!(r#"DELETE FROM reports WHERE id = $1"#, report_id)
            .execute(&mut *tx)
            .await?;

        if res.rows_affected() == 0 {
            return Err(AppError::not_found("Report not found."));
        }

        SecurityEvent::new(SecurityEventKind::AdminReportDeleted)
            .actor(admin_id)
            .client(client)
            .metadata(json!({ "reportId": report_id }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    async fn insert(
        conn: &mut PgConnection,
        report_type: ReportType,
        automatic: bool,
        reason: Option<&str>,
        reporter_id: Option<Uuid>,
        reporter_email: Option<&str>,
        details: ReportedTaskDto,
    ) -> AppResult<Uuid> {
        let id = sqlx::query_scalar!(
            r#"INSERT INTO reports (report_type, automatic, reason, reporter_id, reporter_email, details)
               VALUES ($1, $2, $3, $4, $5, $6)
               RETURNING id"#,
            report_type.as_str(),
            automatic,
            reason,
            reporter_id,
            reporter_email,
            Json(details) as _
        )
        .fetch_one(conn)
        .await?;

        Ok(id)
    }
}
