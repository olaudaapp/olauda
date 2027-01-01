//! Which files still have to be screened because Google Gemini gave no answer
//! when they were uploaded. `uploads::late_screening` does the screening.

use super::service::AssetPurpose;
use crate::common::cloudinary::ResourceType;
use sqlx::{PgConnection, PgExecutor, PgPool};
use uuid::Uuid;

/// The pause before the second attempt, which doubles with each one up to an
/// hour: an outage is mostly over within minutes, and none is worth a call for
/// every file all the time.
const FIRST_PAUSE_MINUTES: i32 = 5;

/// A file members can see that nobody has screened yet.
pub struct UnscreenedFile {
    pub id: Uuid,
    pub public_id: String,
    pub resource_type: ResourceType,
    pub format: String,
    pub original_name: Option<String>,
    /// `None` once they deleted their account.
    pub uploader: Option<Uuid>,
    /// Of the task or note it is attached to; pictures have none.
    pub tenant_id: Option<Uuid>,
    /// The group does without Gemini by now, as its other uploads do.
    pub group_declined: bool,
    /// The uploader lets Gemini process what they add.
    pub uploader_allows: bool,
    pub waiting_days: i32,
}

/// Has the file screened as soon as it is in use.
pub async fn postpone(db: impl PgExecutor<'_>, asset_id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        r#"UPDATE assets SET screening_due_at = now() + make_interval(mins => $2)
           WHERE id = $1"#,
        asset_id,
        FIRST_PAUSE_MINUTES
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Takes the file that is due the longest and sets when it is next, should this
/// attempt fail as well. One that only waits in a form is nobody else's to see
/// and is left alone. Skipping locked rows lets several instances work side by
/// side.
pub async fn claim_next(db: &PgPool) -> sqlx::Result<Option<UnscreenedFile>> {
    sqlx::query_as!(
        UnscreenedFile,
        r#"WITH due AS (
               UPDATE assets
               SET screening_attempts = screening_attempts + 1,
                   screening_due_at = now() + LEAST(
                       interval '1 hour',
                       make_interval(mins => $2) * power(2, LEAST(screening_attempts + 1, 10))
                   )
               WHERE id = (
                   SELECT a.id FROM assets a
                   WHERE a.screening_due_at <= now()
                     AND a.id IN (SELECT id FROM unscreened_files())
                   ORDER BY a.screening_due_at
                   LIMIT 1
                   FOR UPDATE SKIP LOCKED
               )
               RETURNING id, purpose, public_id, resource_type, format, original_name,
                         uploaded_by, uploaded_at, thumbnail_id
           )
           -- Of an office document, only the preview it carries can be looked at.
           SELECT due.id AS "id!",
                  COALESCE(preview.public_id, due.public_id) AS "public_id!",
                  COALESCE(preview.resource_type, due.resource_type)
                      AS "resource_type!: ResourceType",
                  COALESCE(preview.format, due.format) AS "format!",
                  due.original_name AS "original_name?",
                  due.uploaded_by AS "uploader?",
                  g.id AS "tenant_id?",
                  due.purpose = $1 AND NOT COALESCE(g.ai_processing, false)
                      AS "group_declined!",
                  COALESCE((u.preferences->>'aiProcessing')::boolean, false)
                      AS "uploader_allows!",
                  EXTRACT(day FROM now() - due.uploaded_at)::integer AS "waiting_days!"
           FROM due
           LEFT JOIN assets preview ON preview.id = due.thumbnail_id
           LEFT JOIN users u ON u.id = due.uploaded_by
           LEFT JOIN groups g ON g.id = COALESCE(
               (SELECT i.tenant_id FROM item_attachments at
                JOIN items i ON i.id = at.item_id WHERE at.asset_id = due.id LIMIT 1),
               (SELECT n.tenant_id FROM note_attachments at
                JOIN notes n ON n.id = at.note_id WHERE at.asset_id = due.id LIMIT 1)
           )"#,
        AssetPurpose::Attachment as AssetPurpose,
        FIRST_PAUSE_MINUTES
    )
    .fetch_optional(db)
    .await
}

/// The file needs no screening any more.
pub async fn finish(conn: &mut PgConnection, asset_id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        r#"UPDATE assets SET screening_due_at = NULL WHERE id = $1"#,
        asset_id
    )
    .execute(conn)
    .await?;
    Ok(())
}
