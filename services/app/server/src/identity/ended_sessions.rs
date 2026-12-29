//! Sessions the authorization server announced as ended, for the routes that
//! must not wait for an access token to expire: the MCP endpoint, so an AI
//! assistant the user disconnected loses its access at once rather than
//! within five minutes. The web app's sessions end through `web_sessions`.

use crate::error::AppResult;
use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

/// Records the sessions as ended and forgets those that ended long enough ago
/// that every access token issued in them has expired: their lifetime, a
/// generous clock leeway, and time for a late event.
pub async fn record(conn: &mut PgConnection, session_ids: &[Uuid]) -> AppResult<()> {
    if session_ids.is_empty() {
        return Ok(());
    }
    sqlx::query!(
        r#"WITH pruned AS (
               DELETE FROM ended_sessions WHERE ended_at < now() - interval '15 minutes'
           ), unregistered AS (
               DELETE FROM push_devices WHERE session_id = ANY($1::uuid[])
           ), widgets AS (
               DELETE FROM widget_tokens WHERE session_id = ANY($1::uuid[])
           )
           INSERT INTO ended_sessions (session_id)
           SELECT unnest($1::uuid[])
           ON CONFLICT (session_id) DO NOTHING"#,
        session_ids,
    )
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn has_ended<'e>(db: impl PgExecutor<'e>, session_id: Uuid) -> AppResult<bool> {
    Ok(sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM ended_sessions WHERE session_id = $1) AS "ended!""#,
        session_id
    )
    .fetch_one(db)
    .await?)
}
