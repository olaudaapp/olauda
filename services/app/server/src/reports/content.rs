//! Deletes reported content on a superadmin's decision. The groups it was in
//! learn of it like of any other deletion, and its files go with the asset
//! sweep, which the caller wakes once the deletion is committed.

use super::dto::ReportType;
use crate::{
    error::AppResult,
    items::solution,
    realtime::event::{AccountTopic, AdminTopic, GroupTopic, Notice},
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
        ReportType::Task => delete_task(conn, content_id).await,
        ReportType::Note => delete_note(conn, content_id).await,
        ReportType::Media => remove_file(conn, content_id).await,
    }
}

async fn delete_task(conn: &mut PgConnection, item_id: Uuid) -> AppResult<Option<Vec<Notice>>> {
    let group = sqlx::query_scalar!(
        r#"DELETE FROM items WHERE id = $1 RETURNING tenant_id"#,
        item_id
    )
    .fetch_optional(conn)
    .await?;

    Ok(group.map(|group| {
        vec![
            Notice::group(group, GroupTopic::Tasks),
            Notice::admin(AdminTopic::Groups),
        ]
    }))
}

async fn delete_note(conn: &mut PgConnection, note_id: Uuid) -> AppResult<Option<Vec<Notice>>> {
    let group = sqlx::query_scalar!(
        r#"DELETE FROM notes WHERE id = $1 RETURNING tenant_id"#,
        note_id
    )
    .fetch_optional(conn)
    .await?;

    Ok(group.map(|group| vec![Notice::group(group, GroupTopic::Notes)]))
}

/// Takes the file out of every task and note, and from the group or user whose
/// picture it is. Marking it claimed keeps an upload that is still waiting for
/// its task from being attached after all, and lets the sweep delete it.
async fn remove_file(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<Option<Vec<Notice>>> {
    solution::discard_with_file(conn, asset_id).await?;

    let uses = sqlx::query!(
        r#"WITH item_uses AS (
               DELETE FROM item_attachments WHERE asset_id = $1 RETURNING item_id
           ),
           note_uses AS (
               DELETE FROM note_attachments WHERE asset_id = $1 RETURNING note_id
           ),
           picture_uses AS (
               UPDATE groups SET avatar_id = NULL WHERE avatar_id = $1 RETURNING id
           ),
           profile_uses AS (
               UPDATE users SET avatar_id = NULL WHERE avatar_id = $1 RETURNING id
           ),
           claimed AS (
               UPDATE assets SET claimed_at = COALESCE(claimed_at, now()) WHERE id = $1
               RETURNING id
           )
           SELECT
               ARRAY(SELECT DISTINCT i.tenant_id FROM item_uses u JOIN items i ON i.id = u.item_id)
                   AS "task_groups!",
               ARRAY(SELECT DISTINCT n.tenant_id FROM note_uses u JOIN notes n ON n.id = u.note_id)
                   AS "note_groups!",
               ARRAY(SELECT id FROM picture_uses) AS "picture_groups!",
               (SELECT id FROM profile_uses) AS "profile_user?",
               ARRAY(SELECT ur.tenant_id FROM profile_uses u JOIN user_roles ur ON ur.user_id = u.id
                     WHERE ur.tenant_id IS NOT NULL) AS "profile_groups!",
               EXISTS (SELECT 1 FROM claimed) AS "existed!""#,
        asset_id
    )
    .fetch_one(conn)
    .await?;

    if !uses.existed {
        return Ok(None);
    }
    let mut notices: Vec<Notice> = uses
        .task_groups
        .into_iter()
        .map(|group| Notice::group(group, GroupTopic::Tasks))
        .chain(
            uses.note_groups
                .into_iter()
                .map(|group| Notice::group(group, GroupTopic::Notes)),
        )
        .chain(
            uses.picture_groups
                .into_iter()
                .map(|group| Notice::group(group, GroupTopic::Settings)),
        )
        .collect();
    if !notices.is_empty() {
        notices.push(Notice::admin(AdminTopic::Groups));
    }
    if let Some(user) = uses.profile_user {
        notices.push(Notice::account(user, AccountTopic::Profile));
        notices.extend(
            uses.profile_groups
                .into_iter()
                .map(|group| Notice::group(group, GroupTopic::Members)),
        );
    }
    Ok(Some(notices))
}
