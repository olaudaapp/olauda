//! The activity log (`user_activity`): what users do in the app, from opening
//! a page to checking off a task. An entry goes after 30 days or with its
//! account; what has to outlive that belongs in the security log.

use serde_json::Value;
use sqlx::PgExecutor;
use uuid::Uuid;

/// Adds an entry, in the transaction of the change it describes wherever there
/// is one.
pub async fn record_activity(
    db: impl PgExecutor<'_>,
    user_id: Uuid,
    kind: &str,
    meta: impl Into<Option<Value>>,
) -> Result<(), sqlx::Error> {
    let meta: Option<Value> = meta.into();
    sqlx::query!(
        r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
        user_id,
        kind,
        meta
    )
    .execute(db)
    .await?;
    Ok(())
}
