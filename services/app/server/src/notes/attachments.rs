//! Files attached to notes, kept like those of tasks: an attachment links a
//! note to an upload the attaching member made themselves.

use crate::{
    assets::{
        dto::FileDto,
        service::{AssetPurpose, claim},
        stored_file,
    },
    common::{cloudinary::Cloudinary, name_generator::generate_user_name},
    error::{AppError, AppResult},
    items::{
        attachments::{AttachmentCount, AttachmentDto},
        category::AttachmentQuota,
    },
};
use sqlx::{PgConnection, PgExecutor};
use std::collections::HashMap;
use uuid::Uuid;

/// Board photos are what notes hold most, and a single lesson can fill
/// several, so a note takes more than a task.
pub const NOTE_ATTACHMENT_QUOTA: AttachmentQuota = AttachmentQuota {
    per_uploader: 12,
    total: 24,
};

/// The attachments of `note_ids`, in the order they were added.
pub async fn of_notes(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    note_ids: &[Uuid],
    include_creator_email: bool,
) -> AppResult<HashMap<Uuid, Vec<AttachmentDto>>> {
    if note_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query!(
        r#"SELECT na.note_id, na.id, na.created_by, na.created_at, na.asset_id,
                  u.email AS "creator_email?: String"
           FROM note_attachments na
           LEFT JOIN users u ON u.id = na.created_by
           WHERE na.note_id = ANY($1)
           ORDER BY na.created_at, na.id"#,
        note_ids
    )
    .fetch_all(&mut *conn)
    .await?;

    let asset_ids: Vec<Uuid> = rows.iter().map(|row| row.asset_id).collect();
    let files = stored_file::load(&mut *conn, &asset_ids).await?;

    let mut by_note: HashMap<Uuid, Vec<AttachmentDto>> = HashMap::new();
    for row in rows {
        let file = files
            .get(&row.asset_id)
            .ok_or_else(|| AppError::internal("An attachment's file is missing"))?;
        by_note.entry(row.note_id).or_default().push(AttachmentDto {
            id: row.id,
            created_by: row.created_by,
            created_by_name: row
                .created_by
                .map(|uid| generate_user_name(&uid.to_string())),
            created_by_email: row.creator_email.filter(|_| include_creator_email),
            created_at: row.created_at,
            file: file.to_dto(cloudinary),
        });
    }

    Ok(by_note)
}

pub async fn of_note(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    note_id: Uuid,
    include_creator_email: bool,
) -> AppResult<Vec<AttachmentDto>> {
    Ok(
        of_notes(conn, cloudinary, &[note_id], include_creator_email)
            .await?
            .remove(&note_id)
            .unwrap_or_default(),
    )
}

/// The first file of each of `note_ids` that has one, which lists show as the
/// note's picture.
pub async fn covers_of(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    note_ids: &[Uuid],
) -> AppResult<HashMap<Uuid, FileDto>> {
    if note_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query!(
        r#"SELECT DISTINCT ON (note_id) note_id, asset_id FROM note_attachments
           WHERE note_id = ANY($1)
           ORDER BY note_id, created_at, id"#,
        note_ids
    )
    .fetch_all(&mut *conn)
    .await?;

    let asset_ids: Vec<Uuid> = rows.iter().map(|row| row.asset_id).collect();
    let files = stored_file::load(&mut *conn, &asset_ids).await?;

    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let file = files.get(&row.asset_id)?;
            Some((row.note_id, file.to_dto(cloudinary)))
        })
        .collect())
}

pub async fn count<'e>(
    db: impl PgExecutor<'e>,
    note_id: Uuid,
    member: Uuid,
) -> AppResult<AttachmentCount> {
    let row = sqlx::query!(
        r#"SELECT COUNT(*) AS "total!", COUNT(*) FILTER (WHERE created_by = $2) AS "own!"
           FROM note_attachments WHERE note_id = $1"#,
        note_id,
        member
    )
    .fetch_one(db)
    .await?;

    Ok(AttachmentCount {
        total: usize::try_from(row.total).unwrap_or(usize::MAX),
        own: usize::try_from(row.own).unwrap_or(usize::MAX),
    })
}

/// Attaches the uploader's own uploads to the note, keeping the given order.
/// Fails as a whole if any of them is not a claimable upload of theirs, so the
/// caller's transaction leaves the note untouched.
pub async fn attach(
    conn: &mut PgConnection,
    note_id: Uuid,
    uploader: Uuid,
    asset_ids: &[Uuid],
) -> AppResult<Vec<Uuid>> {
    if asset_ids.is_empty() {
        return Ok(Vec::new());
    }

    let mut unique = asset_ids.to_vec();
    unique.sort_unstable();
    unique.dedup();
    if unique.len() != asset_ids.len() {
        return Err(AppError::UploadUnavailable);
    }

    claim(&mut *conn, asset_ids, AssetPurpose::Attachment, uploader).await?;

    // Time-ordered IDs keep attachments added in one statement, which share
    // their `created_at`, in the order they were sent.
    let attachment_ids: Vec<Uuid> = asset_ids.iter().map(|_| Uuid::now_v7()).collect();

    sqlx::query!(
        r#"INSERT INTO note_attachments (id, note_id, asset_id, created_by)
           SELECT requested.id, $1, requested.asset_id, $2
           FROM unnest($3::uuid[], $4::uuid[]) AS requested (id, asset_id)"#,
        note_id,
        uploader,
        &attachment_ids,
        asset_ids
    )
    .execute(&mut *conn)
    .await?;

    Ok(attachment_ids)
}

/// Removes an attachment of the note; the file itself is left to the asset
/// sweep, which the caller wakes once the removal is committed.
pub async fn detach(conn: &mut PgConnection, note_id: Uuid, attachment_id: Uuid) -> AppResult<()> {
    let removed = sqlx::query!(
        r#"DELETE FROM note_attachments WHERE id = $1 AND note_id = $2"#,
        attachment_id,
        note_id
    )
    .execute(conn)
    .await?
    .rows_affected();

    if removed == 0 {
        return Err(AppError::not_found("Attachment not found."));
    }

    Ok(())
}

pub async fn creator_of<'e>(
    db: impl PgExecutor<'e>,
    note_id: Uuid,
    attachment_id: Uuid,
) -> AppResult<Option<Uuid>> {
    sqlx::query_scalar!(
        r#"SELECT created_by FROM note_attachments WHERE id = $1 AND note_id = $2"#,
        attachment_id,
        note_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::not_found("Attachment not found."))
}
