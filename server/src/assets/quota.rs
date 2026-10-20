//! How much one member may upload. The per-client rate limit only slows a
//! single network down; this quota bounds what an account can store, however
//! many networks it uses.
//!
//! Two limits apply. Uploads that wait to be attached use storage nobody sees
//! until the sweep deletes them, so only a few may wait at a time. And the
//! bytes uploaded within a day are capped, which also covers uploading,
//! attaching and deleting in a loop.

use super::{
    file_kind::{MAX_DOCUMENT_BYTES, MIB},
    service::{AssetPurpose, CLAIM_WINDOW_HOURS},
};
use crate::error::{AppError, AppResult};
use chrono::{DateTime, TimeDelta, Utc};
use sqlx::PgConnection;
use uuid::Uuid;

/// A task form full of files plus a group picture, with room to spare.
const MAX_AWAITING_CLAIM: usize = 20;

/// Forty documents or a hundred photos a day, far beyond what a class shares.
const MAX_BYTES_PER_WINDOW: usize = 200 * MIB;
const VOLUME_WINDOW: TimeDelta = TimeDelta::days(1);
const CLAIM_WINDOW: TimeDelta = TimeDelta::hours(CLAIM_WINDOW_HOURS as i64);

/// Previews are taken from a document by the server and stored with it, so
/// only the document counts.
const EXEMPT: AssetPurpose = AssetPurpose::Thumbnail;

// A file at its size limit always fits once the window has emptied, so every
// refusal ends.
const _: () = assert!(MAX_DOCUMENT_BYTES <= MAX_BYTES_PER_WINDOW);

/// PDFs converted from a document have no uploader, so they are left out
/// here and never show up among anyone's uploads.
pub fn applies_to(purpose: AssetPurpose) -> bool {
    !matches!(purpose, EXEMPT | AssetPurpose::Rendition)
}

/// Fails unless `uploader` may store `incoming_bytes` more at `now`. Holds a
/// lock on the uploader until the transaction ends, so the caller records the
/// upload in the same transaction and parallel uploads cannot all pass.
pub async fn reserve(
    conn: &mut PgConnection,
    uploader: Uuid,
    incoming_bytes: usize,
    now: DateTime<Utc>,
) -> AppResult<()> {
    sqlx::query!(
        "SELECT FROM pg_advisory_xact_lock(hashtextextended('uploads:' || $1::uuid, 0))",
        uploader
    )
    .execute(&mut *conn)
    .await?;

    let recent: Vec<RecentUpload> = sqlx::query!(
        r#"SELECT a.uploaded_at,
                  COALESCE(a.byte_size, 0) AS "byte_size!",
                  a.uploaded_at > $3
                      AND NOT EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
                      AND NOT EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
                      AS "awaiting_claim!"
           FROM assets a
           WHERE a.uploaded_by = $1 AND a.uploaded_at > $2 AND a.purpose <> $4
           ORDER BY a.uploaded_at"#,
        uploader,
        now - VOLUME_WINDOW,
        now - CLAIM_WINDOW,
        EXEMPT as AssetPurpose
    )
    .fetch_all(&mut *conn)
    .await?
    .into_iter()
    .map(|row| {
        Ok(RecentUpload {
            uploaded_at: row.uploaded_at,
            byte_size: usize::try_from(row.byte_size)
                .map_err(|_| AppError::internal("Stored asset size is out of range"))?,
            awaiting_claim: row.awaiting_claim,
        })
    })
    .collect::<AppResult<_>>()?;

    match retry_after(&recent, incoming_bytes, now) {
        Some(retry_after) => Err(AppError::UploadQuotaExceeded { retry_after }),
        None => Ok(()),
    }
}

/// One of the uploader's uploads within [`VOLUME_WINDOW`].
#[derive(Debug, Clone, Copy)]
struct RecentUpload {
    uploaded_at: DateTime<Utc>,
    byte_size: usize,
    /// Still within its claim window and attached to nothing.
    awaiting_claim: bool,
}

/// How long until `incoming_bytes` more fit, if they do not fit now. `recent`
/// holds the uploader's uploads within [`VOLUME_WINDOW`], oldest first.
fn retry_after(
    recent: &[RecentUpload],
    incoming_bytes: usize,
    now: DateTime<Utc>,
) -> Option<TimeDelta> {
    [
        claim_slot_frees_at(recent),
        volume_frees_at(recent, incoming_bytes),
    ]
    .into_iter()
    .flatten()
    .map(|frees_at| frees_at - now)
    .filter(|wait| *wait > TimeDelta::zero())
    .max()
}

/// When another upload may wait to be attached, if none may now: once enough
/// waiting ones have left their claim window. Attaching one frees its slot
/// sooner, which a client simply finds out by trying again.
fn claim_slot_frees_at(recent: &[RecentUpload]) -> Option<DateTime<Utc>> {
    let mut awaiting = recent.iter().filter(|upload| upload.awaiting_claim);
    let last_to_leave = awaiting.clone().count().checked_sub(MAX_AWAITING_CLAIM)?;

    awaiting
        .nth(last_to_leave)
        .map(|upload| upload.uploaded_at + CLAIM_WINDOW)
}

/// When `incoming_bytes` more fit into the window, if they do not fit now:
/// once enough of the oldest uploads have left it.
fn volume_frees_at(recent: &[RecentUpload], incoming_bytes: usize) -> Option<DateTime<Utc>> {
    let budget = MAX_BYTES_PER_WINDOW.saturating_sub(incoming_bytes);
    let mut used: usize = recent.iter().map(|upload| upload.byte_size).sum();
    if used <= budget {
        return None;
    }

    recent.iter().find_map(|upload| {
        used -= upload.byte_size;
        (used <= budget).then_some(upload.uploaded_at + VOLUME_WINDOW)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const PHOTO: usize = 2 * MIB;
    const DOCUMENT: usize = MAX_DOCUMENT_BYTES;

    fn now() -> DateTime<Utc> {
        DateTime::from_timestamp(1_800_000_000, 0).unwrap()
    }

    /// `count` uploads a minute apart, the oldest `oldest_hours_ago` hours ago.
    fn series(
        count: i64,
        oldest_hours_ago: i64,
        byte_size: usize,
        awaiting_claim: bool,
    ) -> Vec<RecentUpload> {
        (0..count)
            .map(|i| RecentUpload {
                uploaded_at: now() - TimeDelta::hours(oldest_hours_ago) + TimeDelta::minutes(i),
                byte_size,
                awaiting_claim,
            })
            .collect()
    }

    #[test]
    fn a_member_without_recent_uploads_may_upload() {
        assert_eq!(retry_after(&[], DOCUMENT, now()), None);
    }

    #[test]
    fn uploads_below_both_limits_pass() {
        let recent = series(19, 10, PHOTO, true);
        assert_eq!(retry_after(&recent, PHOTO, now()), None);
    }

    #[test]
    fn a_full_set_of_waiting_uploads_holds_the_next_one_back() {
        let recent = series(20, 10, PHOTO, true);
        // The oldest leaves its 12-hour claim window first.
        assert_eq!(
            retry_after(&recent, PHOTO, now()),
            Some(TimeDelta::hours(2))
        );
    }

    #[test]
    fn attached_uploads_leave_room_for_waiting_ones() {
        let mut recent = series(20, 22, PHOTO, false);
        recent.extend(series(19, 1, PHOTO, true));
        assert_eq!(retry_after(&recent, PHOTO, now()), None);
    }

    #[test]
    fn a_full_day_holds_the_next_upload_back_until_the_oldest_leaves() {
        // A hundred photos fill the volume exactly.
        let recent = series(100, 20, PHOTO, false);
        assert_eq!(
            retry_after(&recent, PHOTO, now()),
            Some(TimeDelta::hours(4))
        );
    }

    #[test]
    fn a_larger_file_waits_until_enough_old_uploads_have_left() {
        let recent = series(100, 20, PHOTO, false);
        // A document needs three photos to leave; the third one is two minutes
        // younger than the oldest.
        assert_eq!(
            retry_after(&recent, DOCUMENT, now()),
            Some(TimeDelta::hours(4) + TimeDelta::minutes(2))
        );
    }

    #[test]
    fn exactly_filling_the_volume_is_allowed() {
        let recent = series(1, 1, MAX_BYTES_PER_WINDOW - PHOTO, false);
        assert_eq!(retry_after(&recent, PHOTO, now()), None);
        assert!(retry_after(&recent, PHOTO + 1, now()).is_some());
    }

    #[test]
    fn the_longer_of_both_waits_applies() {
        // The oldest upload frees a claim slot after 2 hours, but room in the
        // volume only once it leaves the day after 14.
        let recent = series(20, 10, 10 * MIB, true);
        assert_eq!(
            retry_after(&recent, PHOTO, now()),
            Some(TimeDelta::hours(14))
        );
    }

    #[test]
    fn previews_do_not_count() {
        assert!(!applies_to(AssetPurpose::Thumbnail));
        assert!(!applies_to(AssetPurpose::Rendition));
        assert!(applies_to(AssetPurpose::Attachment));
        assert!(applies_to(AssetPurpose::GroupAvatar));
    }
}
