//! Which office documents still need the PDF clients show in their place, and
//! how far each one got. `uploads::conversion` does the converting.

use super::service::AssetPurpose;
use crate::common::cloudinary::ResourceType;
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// How long a document waits after an attempt before it is tried again. It
/// also frees the claim of a worker that stopped midway.
const RETRY_AFTER_MINUTES: i32 = 15;

pub struct PendingDocument {
    pub id: Uuid,
    pub public_id: String,
    pub format: String,
    /// This one included.
    pub attempts: i16,
}

/// Takes the newest due document and counts the attempt. Skipping locked
/// rows lets several instances work side by side.
pub async fn claim_next(db: &PgPool) -> sqlx::Result<Option<PendingDocument>> {
    sqlx::query_as!(
        PendingDocument,
        r#"UPDATE assets
           SET rendition_attempts = rendition_attempts + 1, rendition_attempted_at = now()
           WHERE id = (
               SELECT a.id FROM assets a
               WHERE a.purpose = $1 AND a.resource_type = $2
                 AND a.rendition_id IS NULL AND a.rendition_failed_at IS NULL
                 AND (a.rendition_attempted_at IS NULL
                      OR a.rendition_attempted_at < now() - make_interval(mins => $3))
                 AND (EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
                      OR EXISTS (SELECT 1 FROM note_attachments WHERE asset_id = a.id))
               ORDER BY a.uploaded_at DESC
               LIMIT 1
               FOR UPDATE SKIP LOCKED
           )
           RETURNING id, public_id, format, rendition_attempts AS attempts"#,
        AssetPurpose::Attachment as AssetPurpose,
        ResourceType::Raw as ResourceType,
        RETRY_AFTER_MINUTES
    )
    .fetch_optional(db)
    .await
}

/// Takes back the attempt of a document that could not be tried. It still
/// waits out the pause, which spaces out the calls while Gotenberg is down.
pub async fn release(db: &PgPool, document: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        r#"UPDATE assets SET rendition_attempts = rendition_attempts - 1 WHERE id = $1"#,
        document
    )
    .execute(db)
    .await?;

    Ok(())
}

/// Shows the PDF in place of its document from now on.
pub async fn link(conn: &mut PgConnection, document: Uuid, rendition: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        r#"WITH rendition AS (
               UPDATE assets SET claimed_at = now() WHERE id = $2 RETURNING id
           )
           UPDATE assets SET rendition_id = (SELECT id FROM rendition) WHERE id = $1"#,
        document,
        rendition
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Marks the document as one that can only be downloaded.
pub async fn mark_failed(conn: &mut PgConnection, document: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        r#"UPDATE assets SET rendition_failed_at = now() WHERE id = $1"#,
        document
    )
    .execute(conn)
    .await?;
    Ok(())
}
