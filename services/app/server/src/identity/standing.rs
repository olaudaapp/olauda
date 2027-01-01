//! Where a user stands on the platform: their platform role and whether their
//! session still counts.

use crate::{common::role::Role, error::AppResult};
use sqlx::PgPool;
use uuid::Uuid;

/// Superadmin is the only platform-wide role; everyone else is a plain user
/// whose rights come from their group memberships.
pub async fn is_superadmin(db: &PgPool, user_id: Uuid) -> AppResult<bool> {
    let is_superadmin = sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM user_roles
               WHERE user_id = $1 AND tenant_id IS NULL AND role_id = $2
           ) AS "is_superadmin!""#,
        user_id,
        Role::Superadmin.db_id_i32()
    )
    .fetch_one(db)
    .await?;

    Ok(is_superadmin)
}

/// The superadmins who can sign in.
pub async fn superadmins(db: &PgPool) -> AppResult<Vec<Uuid>> {
    Ok(sqlx::query_scalar!(
        r#"SELECT user_id FROM user_roles r
           WHERE tenant_id IS NULL AND role_id = $1
             AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = r.user_id)"#,
        Role::Superadmin.db_id_i32()
    )
    .fetch_all(db)
    .await?)
}

/// Where the session an access token was issued for stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionStatus {
    Active,
    /// Signed out, revoked, or the account was banned or deleted.
    Ended,
    /// The session is fine but shutdown turns everyone except superadmins
    /// away. It is kept, so it resumes once shutdown ends.
    Shutdown,
}

impl SessionStatus {
    /// An ended session wins over shutdown: a banned user is signed out
    /// rather than told to come back later.
    pub const fn of(session_active: bool, shutdown_applies: bool) -> Self {
        match (session_active, shutdown_applies) {
            (false, _) => Self::Ended,
            (true, true) => Self::Shutdown,
            (true, false) => Self::Active,
        }
    }
}

/// Whether the account is in good standing, the web session (if the request
/// came with one) has not ended, and shutdown admits the user. An event
/// stream asks again on every change of the account's security, so signing
/// out of the web app or a ban closes it at once; a native app's stream ends
/// with its access token.
pub async fn session_status(
    db: &PgPool,
    user_id: Uuid,
    web_session: Option<Uuid>,
) -> AppResult<SessionStatus> {
    let row = sqlx::query!(
        r#"SELECT EXISTS (
                      SELECT 1 FROM users u
                      WHERE u.id = $1
                        AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                  ) AND ($2::uuid IS NULL OR EXISTS (
                      SELECT 1 FROM web_sessions WHERE id = $2 AND expires_at > now()
                  )) AS "session_active!",
                  ac.shutdown AND NOT EXISTS (
                      SELECT 1 FROM user_roles
                      WHERE user_id = $1 AND tenant_id IS NULL AND role_id = $3
                  ) AS "shutdown_applies!"
           FROM access_controls ac"#,
        user_id,
        web_session,
        Role::Superadmin.db_id_i32()
    )
    .fetch_one(db)
    .await?;

    Ok(SessionStatus::of(row.session_active, row.shutdown_applies))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ended_session_wins_over_shutdown() {
        assert_eq!(SessionStatus::of(false, true), SessionStatus::Ended);
        assert_eq!(SessionStatus::of(false, false), SessionStatus::Ended);
    }

    #[test]
    fn shutdown_turns_away_an_active_session() {
        assert_eq!(SessionStatus::of(true, true), SessionStatus::Shutdown);
        assert_eq!(SessionStatus::of(true, false), SessionStatus::Active);
    }
}
