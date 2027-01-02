//! Files attached to tasks. An attachment links a task to an upload the
//! attaching member made themselves; the file's facts come from the `assets`
//! row the server wrote when it verified the upload.

use super::solution;
use crate::{
    assets::{
        dto::FileDto,
        service::{AssetPurpose, claim},
        stored_file,
    },
    common::cloudinary::Cloudinary,
    error::{AppError, AppResult},
    realtime::event::Notice,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::{PgConnection, PgExecutor};
use std::collections::HashMap;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentDto {
    pub id: Uuid,
    /// Recorded by the server; lets the uploader remove their file again from
    /// a task they do not own.
    pub created_by: Option<Uuid>,
    /// The uploader's name, the same in every group.
    pub created_by_name: Option<String>,
    /// Only for superadmins, who need it to follow up on reports.
    pub created_by_email: Option<String>,
    pub created_at: DateTime<Utc>,
    #[serde(flatten)]
    pub file: FileDto,
}

/// An attachment as stored, with the task or note it belongs to.
pub struct AttachmentRow {
    pub owner_id: Uuid,
    pub id: Uuid,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub asset_id: Uuid,
    pub creator_name: Option<String>,
    pub creator_email: Option<String>,
}

/// The attachments by what they belong to, in the order of the rows.
pub async fn by_owner(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    rows: Vec<AttachmentRow>,
    include_creator_email: bool,
) -> AppResult<HashMap<Uuid, Vec<AttachmentDto>>> {
    let asset_ids: Vec<Uuid> = rows.iter().map(|row| row.asset_id).collect();
    let files = stored_file::load(conn, &asset_ids).await?;

    let mut by_owner: HashMap<Uuid, Vec<AttachmentDto>> = HashMap::new();
    for row in rows {
        let file = files
            .get(&row.asset_id)
            .ok_or_else(|| AppError::internal("An attachment's file is missing"))?;
        by_owner
            .entry(row.owner_id)
            .or_default()
            .push(AttachmentDto {
                id: row.id,
                created_by: row.created_by,
                created_by_name: row.creator_name,
                created_by_email: row.creator_email.filter(|_| include_creator_email),
                created_at: row.created_at,
                file: file.to_dto(cloudinary),
            });
    }
    Ok(by_owner)
}

/// How many attachments a task or note holds, in total and from one member.
pub struct AttachmentCount {
    pub total: usize,
    pub own: usize,
}

impl AttachmentCount {
    pub fn new(total: i64, own: i64) -> Self {
        Self {
            total: usize::try_from(total).unwrap_or(usize::MAX),
            own: usize::try_from(own).unwrap_or(usize::MAX),
        }
    }
}

/// Claims the uploader's own uploads for attachments and gives the ids these
/// get, in the same order. Fails as a whole if any of them is not a claimable
/// upload of theirs, so the caller's transaction changes nothing.
pub async fn claim_uploads(
    conn: &mut PgConnection,
    uploader: Uuid,
    asset_ids: &[Uuid],
) -> AppResult<Vec<Uuid>> {
    let mut unique = asset_ids.to_vec();
    unique.sort_unstable();
    unique.dedup();
    if unique.len() != asset_ids.len() {
        return Err(AppError::UploadUnavailable);
    }

    claim(conn, asset_ids, AssetPurpose::Attachment, uploader).await?;

    // Time-ordered IDs keep attachments added in one statement, which share
    // their `created_at`, in the order they were sent.
    Ok(asset_ids.iter().map(|_| Uuid::now_v7()).collect())
}

/// The attachments of `item_ids`, in the order they were added.
pub async fn of_items(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    item_ids: &[Uuid],
    include_creator_email: bool,
) -> AppResult<HashMap<Uuid, Vec<AttachmentDto>>> {
    if item_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query_as!(
        AttachmentRow,
        r#"SELECT ia.item_id AS owner_id, ia.id, ia.created_by, ia.created_at, ia.asset_id,
                  u.name AS "creator_name?", u.email AS "creator_email?: String"
           FROM item_attachments ia
           LEFT JOIN users u ON u.id = ia.created_by
           WHERE ia.item_id = ANY($1)
           ORDER BY ia.created_at, ia.id"#,
        item_ids
    )
    .fetch_all(&mut *conn)
    .await?;

    by_owner(conn, cloudinary, rows, include_creator_email).await
}

pub async fn of_item(
    conn: &mut PgConnection,
    cloudinary: &Cloudinary,
    item_id: Uuid,
    include_creator_email: bool,
) -> AppResult<Vec<AttachmentDto>> {
    Ok(
        of_items(conn, cloudinary, &[item_id], include_creator_email)
            .await?
            .remove(&item_id)
            .unwrap_or_default(),
    )
}

pub async fn count<'e>(
    db: impl PgExecutor<'e>,
    item_id: Uuid,
    member: Uuid,
) -> AppResult<AttachmentCount> {
    let row = sqlx::query!(
        r#"SELECT COUNT(*) AS "total!", COUNT(*) FILTER (WHERE created_by = $2) AS "own!"
           FROM item_attachments WHERE item_id = $1"#,
        item_id,
        member
    )
    .fetch_one(db)
    .await?;

    Ok(AttachmentCount::new(row.total, row.own))
}

/// Attaches the uploader's own uploads to the item, keeping the given order.
pub async fn attach(
    conn: &mut PgConnection,
    item_id: Uuid,
    uploader: Uuid,
    asset_ids: &[Uuid],
) -> AppResult<Vec<Uuid>> {
    if asset_ids.is_empty() {
        return Ok(Vec::new());
    }
    let attachment_ids = claim_uploads(&mut *conn, uploader, asset_ids).await?;

    sqlx::query!(
        r#"INSERT INTO item_attachments (id, item_id, asset_id, created_by)
           SELECT requested.id, $1, requested.asset_id, $2
           FROM unnest($3::uuid[], $4::uuid[]) AS requested (id, asset_id)"#,
        item_id,
        uploader,
        &attachment_ids,
        asset_ids
    )
    .execute(&mut *conn)
    .await?;

    Ok(attachment_ids)
}

/// Removes an attachment of the item; the file itself is left to the asset
/// sweep, which the caller wakes once the removal is committed.
pub async fn detach(conn: &mut PgConnection, item_id: Uuid, attachment_id: Uuid) -> AppResult<()> {
    let removed = sqlx::query!(
        r#"DELETE FROM item_attachments WHERE id = $1 AND item_id = $2"#,
        attachment_id,
        item_id
    )
    .execute(conn)
    .await?
    .rows_affected();

    if removed == 0 {
        return Err(AppError::not_found("Attachment not found."));
    }

    Ok(())
}

/// Takes the file out of every task and returns what to announce.
pub async fn remove_file(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<Vec<Notice>> {
    solution::discard_with_file(conn, asset_id).await?;

    let tasks = sqlx::query!(
        r#"WITH removed AS (
               DELETE FROM item_attachments WHERE asset_id = $1 RETURNING item_id
           )
           SELECT DISTINCT i.tenant_id, i.visible_to
           FROM removed r JOIN items i ON i.id = r.item_id"#,
        asset_id
    )
    .fetch_all(conn)
    .await?;

    Ok(tasks
        .into_iter()
        .map(|task| Notice::task(task.tenant_id, task.visible_to))
        .collect())
}

pub async fn creator_of<'e>(
    db: impl PgExecutor<'e>,
    item_id: Uuid,
    attachment_id: Uuid,
) -> AppResult<Option<Uuid>> {
    sqlx::query_scalar!(
        r#"SELECT created_by FROM item_attachments WHERE id = $1 AND item_id = $2"#,
        attachment_id,
        item_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::not_found("Attachment not found."))
}
