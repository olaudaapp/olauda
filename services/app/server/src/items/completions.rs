//! How many members completed each task. The whole group sees the numbers, but
//! never whose checks they are.

use crate::error::AppResult;
use sqlx::{PgConnection, PgExecutor};
use std::collections::HashMap;
use uuid::Uuid;

/// In a smaller group, a number would give away who it was.
const MIN_MEMBERS: i64 = 5;

/// Whether the group is told how many completed the task. Of a private one, it
/// doesn't even know that it exists.
pub async fn are_shown_of<'e>(
    db: impl PgExecutor<'e>,
    tenant_id: Uuid,
    item_id: Uuid,
) -> AppResult<bool> {
    Ok(sqlx::query_scalar!(
        r#"SELECT count(*) >= $2
                  AND EXISTS (SELECT 1 FROM items WHERE id = $3 AND visible_to IS NULL)
                  AS "shown!"
           FROM user_roles WHERE tenant_id = $1"#,
        tenant_id,
        MIN_MEMBERS,
        item_id
    )
    .fetch_one(db)
    .await?)
}

async fn are_shown<'e>(db: impl PgExecutor<'e>, tenant_id: Uuid) -> AppResult<bool> {
    Ok(sqlx::query_scalar!(
        r#"SELECT count(*) >= $2 AS "shown!" FROM user_roles WHERE tenant_id = $1"#,
        tenant_id,
        MIN_MEMBERS
    )
    .fetch_one(db)
    .await?)
}

/// How many members besides `user_id` completed each task, where any did.
/// `None` when the group isn't told.
pub async fn by_others(
    conn: &mut PgConnection,
    tenant_id: Uuid,
    user_id: Uuid,
) -> AppResult<Option<HashMap<Uuid, i64>>> {
    if !are_shown(&mut *conn, tenant_id).await? {
        return Ok(None);
    }

    // A check outlives its member's leaving, but counts only while they are in.
    let rows = sqlx::query!(
        r#"SELECT k.item_id, count(*) AS "completed!"
           FROM keep_checked k
           JOIN items i ON i.id = k.item_id
           JOIN user_roles r ON r.user_id = k.user_id AND r.tenant_id = i.tenant_id
           WHERE i.tenant_id = $1 AND i.visible_to IS NULL AND k.user_id <> $2
           GROUP BY k.item_id"#,
        tenant_id,
        user_id
    )
    .fetch_all(conn)
    .await?;

    Ok(Some(
        rows.into_iter()
            .map(|row| (row.item_id, row.completed))
            .collect(),
    ))
}
