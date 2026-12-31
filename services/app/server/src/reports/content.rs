//! Deletes reported content on a superadmin's decision. The groups it was in
//! learn of it like of any other deletion, and its files go with the asset
//! sweep, which the caller wakes once the deletion is committed.

use super::dto::ReportType;
use crate::{
    assets,
    error::AppResult,
    group, items, notes,
    realtime::event::{AdminTopic, Notice},
    user,
};
use sqlx::PgConnection;
use uuid::Uuid;

/// Deletes the task, note or file `content_id` names and returns what to
/// announce once it is gone, or `None` when it was already gone.
pub async fn delete(
    conn: &mut PgConnection,
    report_type: ReportType,
    content_id: Uuid,
) -> AppResult<Option<Vec<Notice>>> {
    match report_type {
        ReportType::Task => items::service::delete_item_row(conn, content_id).await,
        ReportType::Note => notes::service::delete_note_row(conn, content_id).await,
        ReportType::Media => remove_file(conn, content_id).await,
    }
}

/// Takes the file out of every task and note, and from the group or user whose
/// picture it is.
async fn remove_file(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<Option<Vec<Notice>>> {
    // Before anything else, so whoever is attaching the file right now is
    // either done, and loses it below, or no longer can.
    if !assets::service::withdraw(conn, asset_id).await? {
        return Ok(None);
    }

    let mut notices = items::attachments::remove_file(conn, asset_id).await?;
    notices.extend(notes::attachments::remove_file(conn, asset_id).await?);
    notices.extend(group::service::remove_picture(conn, asset_id).await?);
    if !notices.is_empty() {
        notices.push(Notice::admin(AdminTopic::Groups));
    }
    notices.extend(user::service::remove_picture(conn, asset_id).await?);
    Ok(Some(notices))
}
