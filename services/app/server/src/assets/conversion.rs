//! Converts attached office documents to PDF, which clients show in place of
//! the document. Conversion runs apart from the upload, so an upload never
//! waits on LibreOffice, and only for documents attached to a task, so an
//! abandoned upload costs nothing. A failed conversion is retried a few times;
//! documents stored before conversions existed are picked up the same way.
//! Gotenberg runs LibreOffice on documents members wrote, so it is deployed
//! apart from everything else (see `common/gotenberg.rs`).

use super::{
    file_kind::{self, MIB, Signature},
    service::{AssetPurpose, AssetService},
};
use crate::{
    common::{
        cloudinary::{Cloudinary, CloudinaryError, ResourceType},
        gotenberg::{ConversionError, Gotenberg},
    },
    error::AppError,
    items::{solution, solvable::SolvabilityChecks},
    realtime::event::{GroupTopic, Notice, publish},
    state::AppState,
};
use sqlx::{PgConnection, PgPool};
use std::time::Duration;
use tokio::time::MissedTickBehavior;
use uuid::Uuid;

/// Attaching a document wakes the worker; the interval catches what a wake-up
/// cannot, such as retries and documents attached on another instance.
const POLL_INTERVAL: Duration = Duration::from_secs(5 * 60);
const MAX_ATTEMPTS: i16 = 3;
/// How long a document waits after an attempt before it is tried again. It
/// also frees the claim of a worker that stopped midway.
const RETRY_AFTER_MINUTES: i32 = 15;
/// Cloudinary's limit for a PDF on its smallest plan.
pub(crate) const MAX_PDF_BYTES: usize = 10 * MIB;

pub fn spawn(state: &AppState) {
    let worker = Worker {
        db: state.db.clone(),
        cloudinary: state.cloudinary.clone(),
        solvability: state.solvability.clone(),
        gotenberg: state.gotenberg.clone(),
        assets: AssetService::from_state(state),
    };
    let wakeup = state.conversions.clone();

    tokio::spawn(async move {
        let mut interval = tokio::time::interval(POLL_INTERVAL);
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            tokio::select! {
                _ = interval.tick() => {}
                () = wakeup.woken() => {}
            }
            if let Err(e) = worker.convert_pending().await {
                tracing::warn!("Document conversion pass failed: {e}");
            }
        }
    });
}

#[derive(Debug, thiserror::Error)]
pub(crate) enum Failure {
    #[error(transparent)]
    Converter(#[from] ConversionError),
    #[error("Gotenberg did not return a PDF")]
    NotPdf,
    #[error(transparent)]
    Cloudinary(#[from] CloudinaryError),
    #[error(transparent)]
    Storage(#[from] AppError),
    #[error(transparent)]
    Database(#[from] sqlx::Error),
}

struct PendingDocument {
    id: Uuid,
    public_id: String,
    format: String,
    /// This one included.
    attempts: i16,
}

struct Worker {
    db: PgPool,
    cloudinary: Cloudinary,
    solvability: SolvabilityChecks,
    gotenberg: Gotenberg,
    assets: AssetService,
}

/// A draft needs a temporary PDF before the document has an owner. Only
/// the background worker stores the rendition once the member saves it.
pub(crate) async fn document_pdf(
    cloudinary: &Cloudinary,
    gotenberg: &Gotenberg,
    public_id: &str,
    format: &str,
) -> Result<Vec<u8>, Failure> {
    let original = cloudinary
        .download(public_id, ResourceType::Raw, format)
        .await?;
    let pdf = gotenberg
        .convert_to_pdf(original, format, MAX_PDF_BYTES)
        .await?;
    if file_kind::sniff(&pdf) != Some(Signature::Pdf) {
        return Err(Failure::NotPdf);
    }
    Ok(pdf)
}

impl Worker {
    /// Converts one document after another until none is due.
    async fn convert_pending(&self) -> sqlx::Result<()> {
        while let Some(document) = self.claim_next().await? {
            // A worker that stopped during the last attempt left it counted
            // but unfinished.
            if document.attempts > MAX_ATTEMPTS {
                self.give_up(document.id).await?;
                continue;
            }

            match self.convert(&document).await {
                Ok(()) => {}
                // Every other document would fail the same way, and this one
                // is not to blame.
                Err(Failure::Converter(ConversionError::Unavailable(e))) => {
                    tracing::warn!("Gotenberg is unreachable: {e}");
                    self.release(document.id).await?;
                    return Ok(());
                }
                Err(e) => {
                    tracing::warn!(
                        public_id = document.public_id,
                        "Converting a document failed: {e}"
                    );
                    if document.attempts == MAX_ATTEMPTS {
                        self.give_up(document.id).await?;
                    }
                }
            }
        }

        Ok(())
    }

    /// Takes the newest due document and counts the attempt. Skipping locked
    /// rows lets several instances work side by side.
    async fn claim_next(&self) -> sqlx::Result<Option<PendingDocument>> {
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
        .fetch_optional(&self.db)
        .await
    }

    /// Takes back the attempt of a document that could not be tried. It still
    /// waits out the pause, which spaces out the calls while Gotenberg is down.
    async fn release(&self, document: Uuid) -> sqlx::Result<()> {
        sqlx::query!(
            r#"UPDATE assets SET rendition_attempts = rendition_attempts - 1 WHERE id = $1"#,
            document
        )
        .execute(&self.db)
        .await?;

        Ok(())
    }

    async fn convert(&self, document: &PendingDocument) -> Result<(), Failure> {
        let pdf = document_pdf(
            &self.cloudinary,
            &self.gotenberg,
            &document.public_id,
            &document.format,
        )
        .await?;
        let rendition = self.assets.store_rendition(pdf).await?;
        let attached_assignment = self.link(document.id, rendition).await?;
        if let Some((tenant_id, item_id)) = attached_assignment {
            self.solvability.request(tenant_id, item_id);
        }

        Ok(())
    }

    /// Links the PDF to its document and tells the document's group, whose
    /// clients then reload the task to show it. A document removed from its
    /// task in the meantime takes the PDF along when the sweep deletes it.
    /// What was written for its task without being able to read it is dropped.
    /// Returns the assignment to check for solvability, if its group and the
    /// member who attached the document still let Gemini process it.
    async fn link(&self, document: Uuid, rendition: Uuid) -> sqlx::Result<Option<(Uuid, Uuid)>> {
        let mut tx = self.db.begin().await?;

        solution::discard_with_file(&mut tx, document).await?;

        sqlx::query!(
            r#"WITH rendition AS (
                   UPDATE assets SET claimed_at = now() WHERE id = $2 RETURNING id
               )
               UPDATE assets SET rendition_id = (SELECT id FROM rendition) WHERE id = $1"#,
            document,
            rendition
        )
        .execute(&mut *tx)
        .await?;

        announce(&mut tx, document).await?;

        let assignment = sqlx::query!(
            r#"SELECT i.tenant_id, i.id AS item_id
               FROM item_attachments at
               JOIN items i ON i.id = at.item_id
               JOIN groups g ON g.id = i.tenant_id
               JOIN users u ON u.id = at.created_by
               WHERE at.asset_id = $1 AND i.category = 'assignment'
                 AND g.ai_processing
                 AND (u.preferences->>'aiProcessing')::boolean
               LIMIT 1"#,
            document
        )
        .fetch_optional(&mut *tx)
        .await?;

        tx.commit().await?;
        Ok(assignment.map(|row| (row.tenant_id, row.item_id)))
    }

    /// Marks the document as one that can only be downloaded, which its
    /// group's clients then show.
    async fn give_up(&self, document: Uuid) -> sqlx::Result<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE assets SET rendition_failed_at = now() WHERE id = $1"#,
            document
        )
        .execute(&mut *tx)
        .await?;

        announce(&mut tx, document).await?;
        tx.commit().await
    }
}

/// Tells the group of the task or note the document is attached to that it
/// changed.
async fn announce(conn: &mut PgConnection, document: Uuid) -> sqlx::Result<()> {
    let task_group = sqlx::query_scalar!(
        r#"SELECT i.tenant_id FROM item_attachments at
           JOIN items i ON i.id = at.item_id
           WHERE at.asset_id = $1"#,
        document
    )
    .fetch_optional(&mut *conn)
    .await?;

    if let Some(group) = task_group {
        return publish(&mut *conn, [Notice::group(group, GroupTopic::Tasks)]).await;
    }

    let note_group = sqlx::query_scalar!(
        r#"SELECT n.tenant_id FROM note_attachments at
           JOIN notes n ON n.id = at.note_id
           WHERE at.asset_id = $1"#,
        document
    )
    .fetch_optional(&mut *conn)
    .await?;

    if let Some(group) = note_group {
        publish(&mut *conn, [Notice::group(group, GroupTopic::Notes)]).await?;
    }
    Ok(())
}
