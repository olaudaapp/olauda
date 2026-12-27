use crate::{
    common::{
        account::{IpLocation, SessionApp, SessionInfo},
        app_build::{AppBuild, AppPlatform},
        client::ClientInfo,
        geoip::GeoIp,
        keys::SigningKey,
        tokens::{
            ACCESS_TOKEN_TTL, ACCESS_TOKEN_TYPE, AccessClaims, AgentAccessClaims,
            FIRST_PARTY_CLIENT_IDS, NATIVE_CLIENT_ID, agent_scope, now_secs,
        },
    },
    config::{REFRESH_REUSE_GRACE, REFRESH_TOKEN_TTL, chrono_ttl},
    error::AppError,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::{DateTime, Utc};
use futures_util::future::join_all;
use ipnetwork::IpNetwork;
use serde_json::json;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgExecutor, PgPool};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

pub type RevokeReason = &'static str;
pub const LOGOUT: RevokeReason = "logout";
pub const LOGOUT_ALL: RevokeReason = "logout_all";
pub const REUSE_DETECTED: RevokeReason = "reuse_detected";
pub const PASSWORD_CHANGE: RevokeReason = "password_change";
pub const ADMIN_REVOKE: RevokeReason = "admin_revoke";
pub const ACCOUNT_DELETED: RevokeReason = "account_deleted";
pub const MFA_CHANGE: RevokeReason = "mfa_change";
/// The user ended one of their sessions from the session list.
pub const SESSION_REVOKED: RevokeReason = "session_revoked";
/// An authorization code came back after it was redeemed, so the session it
/// started may be in the wrong hands (RFC 6749 section 4.1.2).
pub const CODE_REUSE: RevokeReason = "code_reuse";
/// The user disconnected an AI assistant.
pub const AGENT_DISCONNECTED: RevokeReason = "agent_disconnected";
const SESSION_LIMIT: RevokeReason = "session_limit";
/// Sessions of the Olauda apps; assistants are counted on their own.
const MAX_SESSIONS_PER_USER: i64 = 10;
/// Assistants connected at once. Connecting one more disconnects the one
/// used least recently.
const MAX_AGENTS_PER_USER: i64 = 10;

/// Why a refresh bought no new session. Each one signs the client out, so the
/// reason is logged for whoever has to explain an unexpected sign-out.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RefreshRejection {
    /// No such token was issued, or it was cleaned up long ago.
    Unknown,
    Expired,
    /// The session was ended (logout, password change, session limit, ...).
    Revoked,
    /// Replayed after rotation outside the grace window, so treated as theft.
    Reused,
    AccountInactive,
    /// The token was issued to another client than the one presenting it.
    WrongClient,
}

#[derive(Debug)]
pub struct IssuedTokens {
    pub access_token: String,
    pub refresh_token: String,
}

pub struct IssueTokenParams<'a> {
    pub user_id: Uuid,
    pub email: &'a str,
    /// The client the session belongs to; only it can refresh the tokens.
    pub client_id: &'a str,
    pub client: &'a ClientInfo,
    pub app: &'a AppBuild,
    pub origin: SessionOrigin,
    pub access: Access,
}

/// What the access tokens of a session open.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Access {
    /// The Olauda apps: the whole API, as far as the user may go.
    App,
    /// An AI assistant: only the API's MCP endpoint, as far as the user
    /// granted it.
    Agent { may_write: bool },
}

/// Whether a token pair starts a session or continues one.
pub enum SessionOrigin {
    /// A client redeemed the code of an authorization; the session counts
    /// the user as authenticated when they signed in for it, and ends the
    /// browser sign-in the code came from when it ends.
    Authorization {
        authenticated_at: DateTime<Utc>,
        browser_session_id: Option<Uuid>,
    },
    /// A refresh: the pair joins its parent's family and keeps the time the
    /// user last authenticated, so staying signed in never counts as signing
    /// in again.
    Rotation {
        parent_id: Uuid,
        family_id: Uuid,
        authenticated_at: DateTime<Utc>,
    },
}

struct RefreshTokenRow {
    id: Uuid,
    user_id: Uuid,
    client_id: String,
    family_id: Uuid,
    used_at: Option<DateTime<Utc>>,
    revoked_at: Option<DateTime<Utc>>,
    expires_at: DateTime<Utc>,
    authenticated_at: DateTime<Utc>,
}

impl RefreshTokenRow {
    fn used_within_reuse_grace(&self) -> bool {
        self.used_at
            .is_some_and(|used_at| Utc::now() - used_at <= chrono_ttl(REFRESH_REUSE_GRACE))
    }

    /// Why presenting this token again ends its session, if it does.
    fn replay_rejection(&self) -> Option<RefreshRejection> {
        if self.revoked_at.is_some() {
            Some(RefreshRejection::Revoked)
        } else if self.used_within_reuse_grace() {
            None
        } else {
            Some(RefreshRejection::Reused)
        }
    }
}

pub struct TokenService {
    pub db: PgPool,
    signing_key: SigningKey,
    issuer: String,
    audience: String,
    agent_audience: String,
    geoip: GeoIp,
}

/// A session is a token family, not a row: parallel refreshes leave unused
/// sibling tokens behind, and counting those would evict real sessions.
/// Families are ranked by their newest token, which every refresh renews,
/// so the least recently used sessions go first. The apps and the assistants
/// are counted apart, so connecting assistants never signs out a device.
async fn make_room_for_new_session(
    conn: &mut PgConnection,
    user_id: Uuid,
    client_id: &str,
    access: Access,
) -> Result<(), AppError> {
    // The account's row lock makes parallel sign-ins take turns, so each one
    // counts the sessions the one before it started.
    sqlx::query!(
        r#"SELECT id FROM accounts WHERE id = $1 FOR UPDATE"#,
        user_id
    )
    .fetch_optional(&mut *conn)
    .await?;

    let (first_party, limit) = match access {
        Access::App => (true, MAX_SESSIONS_PER_USER),
        Access::Agent { .. } => {
            // An assistant keeps one session: connecting it again replaces it.
            sqlx::query!(
                r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
                   WHERE user_id = $2 AND client_id = $3 AND revoked_at IS NULL"#,
                SESSION_LIMIT,
                user_id,
                client_id,
            )
            .execute(&mut *conn)
            .await?;
            (false, MAX_AGENTS_PER_USER)
        }
    };

    sqlx::query!(
        r#"UPDATE refresh_tokens
           SET revoked_at = now(), revoked_reason = $1
           WHERE user_id = $2
             AND revoked_at IS NULL
             AND family_id IN (
                 SELECT family_id FROM refresh_tokens
                 WHERE user_id = $2
                   AND revoked_at IS NULL
                   AND used_at IS NULL
                   AND expires_at > now()
                   AND (client_id = ANY($4)) = $5
                 GROUP BY family_id
                 ORDER BY max(last_used_at) DESC
                 OFFSET $3
             )"#,
        SESSION_LIMIT,
        user_id,
        limit - 1,
        &FIRST_PARTY_CLIENT_IDS as &[&str],
        first_party,
    )
    .execute(conn)
    .await?;

    Ok(())
}

async fn find_refresh_token<'e>(
    db: impl PgExecutor<'e>,
    hash: &str,
) -> Result<Option<RefreshTokenRow>, AppError> {
    Ok(sqlx::query_as!(
        RefreshTokenRow,
        r#"SELECT id, user_id, client_id, family_id, used_at, revoked_at, expires_at,
                  authenticated_at
           FROM refresh_tokens WHERE token_hash = $1"#,
        hash
    )
    .fetch_optional(db)
    .await?)
}

fn hash_token(token: &str) -> String {
    let mut h = Sha256::new();

    h.update(token.as_bytes());

    hex::encode(h.finalize())
}

fn generate_opaque_token() -> String {
    use base64::prelude::*;

    BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

impl TokenService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            signing_key: state.config.signing_keys.active().clone(),
            issuer: state.config.issuer.clone(),
            audience: state.config.api_origin.clone(),
            agent_audience: state.config.mcp_resource(),
            geoip: GeoIp::from_state(state),
        }
    }

    /// Runs on the caller's connection, so the new session is part of the
    /// caller's transaction and never outlives a redemption that failed later.
    pub async fn issue_pair(
        &self,
        conn: &mut PgConnection,
        p: IssueTokenParams<'_>,
    ) -> Result<(Uuid, IssuedTokens), AppError> {
        let (family_id, parent_id, authenticated_at, browser_session_id) = match p.origin {
            SessionOrigin::Authorization {
                authenticated_at,
                browser_session_id,
            } => {
                make_room_for_new_session(&mut *conn, p.user_id, p.client_id, p.access).await?;
                (Uuid::new_v4(), None, authenticated_at, browser_session_id)
            }
            SessionOrigin::Rotation {
                parent_id,
                family_id,
                authenticated_at,
            } => (family_id, Some(parent_id), authenticated_at, None),
        };

        let refresh_token = generate_opaque_token();

        let token_hash = hash_token(&refresh_token);

        let expires_at = Utc::now() + chrono_ttl(REFRESH_TOKEN_TTL);

        sqlx::query!(
            // A rotation keeps the browser sign-in of the token it replaces.
            r#"INSERT INTO refresh_tokens
                (user_id, client_id, token_hash, family_id, parent_id, expires_at,
                 user_agent, ip_address, authenticated_at, browser_session_id,
                 app_platform, app_version)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
                       COALESCE($10, (SELECT browser_session_id FROM refresh_tokens WHERE id = $5)),
                       $11, $12)"#,
            p.user_id,
            p.client_id,
            token_hash,
            family_id,
            parent_id,
            expires_at,
            p.client.user_agent.as_deref(),
            p.client.ip.map(IpNetwork::from),
            authenticated_at,
            browser_session_id,
            p.app.platform as Option<AppPlatform>,
            p.app.version.as_deref(),
        )
        .execute(&mut *conn)
        .await?;

        let session = SignedSession {
            user_id: p.user_id,
            email: p.email,
            client_id: p.client_id,
            session_id: family_id,
            authenticated_at,
        };
        let access_token = match p.access {
            Access::App => self.sign_access(&session)?,
            Access::Agent { may_write } => self.sign_agent_access(&session, may_write)?,
        };

        Ok((
            family_id,
            IssuedTokens {
                access_token,
                refresh_token,
            },
        ))
    }

    fn sign_access(&self, session: &SignedSession<'_>) -> Result<String, AppError> {
        let now = now_secs();
        let claims = AccessClaims {
            iss: self.issuer.clone(),
            sub: session.user_id,
            aud: self.audience.clone(),
            exp: now + ACCESS_TOKEN_TTL.as_secs(),
            iat: now,
            jti: Uuid::new_v4(),
            client_id: session.client_id.to_owned(),
            sid: session.session_id,
            email: session.email.to_owned(),
            auth_time: session.authenticated_at.timestamp(),
        };

        self.signing_key
            .sign(ACCESS_TOKEN_TYPE, &claims)
            .map_err(|e| AppError::internal(format!("Failed to sign access token: {e}")))
    }

    fn sign_agent_access(
        &self,
        session: &SignedSession<'_>,
        may_write: bool,
    ) -> Result<String, AppError> {
        let now = now_secs();
        let claims = AgentAccessClaims {
            iss: self.issuer.clone(),
            sub: session.user_id,
            aud: self.agent_audience.clone(),
            exp: now + ACCESS_TOKEN_TTL.as_secs(),
            iat: now,
            jti: Uuid::new_v4(),
            client_id: session.client_id.to_owned(),
            sid: session.session_id,
            email: session.email.to_owned(),
            auth_time: session.authenticated_at.timestamp(),
            scope: agent_scope(may_write),
        };

        self.signing_key
            .sign(ACCESS_TOKEN_TYPE, &claims)
            .map_err(|e| AppError::internal(format!("Failed to sign access token: {e}")))
    }

    /// Records that the user just proved who they are in this session.
    /// Refreshes carry the time over, so every device of the session counts
    /// as confirmed.
    pub async fn confirm_identity(&self, user_id: Uuid, session_id: Uuid) -> Result<(), AppError> {
        let confirmed = sqlx::query!(
            r#"UPDATE refresh_tokens SET authenticated_at = now()
               WHERE family_id = $1 AND user_id = $2 AND revoked_at IS NULL"#,
            session_id,
            user_id
        )
        .execute(&self.db)
        .await?
        .rows_affected();

        if confirmed == 0 {
            return Err(AppError::TokenExpired);
        }
        Ok(())
    }

    /// The user a refresh token was issued for, whatever became of it since.
    pub async fn refresh_token_user(
        &self,
        presented_token: &str,
    ) -> Result<Option<Uuid>, AppError> {
        Ok(find_refresh_token(&self.db, &hash_token(presented_token))
            .await?
            .map(|row| row.user_id))
    }

    pub async fn rotate(
        &self,
        presented_token: &str,
        client_id: &str,
        client: &ClientInfo,
        app: &AppBuild,
        access: Access,
    ) -> Result<Result<IssuedTokens, RefreshRejection>, AppError> {
        let hash = hash_token(presented_token);

        let Some(row) = find_refresh_token(&self.db, &hash).await? else {
            return Ok(Err(RefreshRejection::Unknown));
        };

        if row.expires_at < Utc::now() {
            return Ok(Err(RefreshRejection::Expired));
        }

        // A client presenting another's token learns nothing and changes
        // nothing about it.
        if row.client_id != client_id {
            return Ok(Err(RefreshRejection::WrongClient));
        }

        let mut tx = self.db.begin().await?;

        // The confirmation time comes from the row as it is now: a reauth may
        // have renewed it since the first read.
        let consumed = sqlx::query_scalar!(
            r#"UPDATE refresh_tokens SET used_at = now()
               WHERE id = $1 AND used_at IS NULL AND revoked_at IS NULL
               RETURNING authenticated_at"#,
            row.id
        )
        .fetch_optional(&mut *tx)
        .await?;

        let authenticated_at = if let Some(authenticated_at) = consumed {
            authenticated_at
        } else {
            // Re-read so a concurrent consume or revoke is judged on current state.
            let Some(current) = find_refresh_token(&mut *tx, &hash).await? else {
                return Ok(Err(RefreshRejection::Unknown));
            };

            // Parallel refreshes (several tabs, a reload racing an in-flight
            // refresh) legitimately present the same token moments apart and get
            // a sibling pair in the same family. Only a replay outside the grace
            // window, or of a revoked token, is treated as theft.
            if let Some(rejection) = current.replay_rejection() {
                if rejection == RefreshRejection::Reused {
                    tracing::warn!(
                        "Refresh token reuse detected for user {}, family {}",
                        current.user_id,
                        current.family_id
                    );
                    SecurityEvent::new(SecurityEventKind::RefreshTokenReused)
                        .user(current.user_id)
                        .client(client)
                        .metadata(json!({ "sessionId": current.family_id }))
                        .record(&mut *tx)
                        .await?;
                }

                self.revoke_family(&mut tx, current.family_id, REUSE_DETECTED)
                    .await?;
                tx.commit().await?;

                return Ok(Err(rejection));
            }
            current.authenticated_at
        };

        let Some(user) = load_active_user(&mut *tx, row.user_id).await? else {
            self.revoke_family(&mut tx, row.family_id, ADMIN_REVOKE)
                .await?;
            tx.commit().await?;
            return Ok(Err(RefreshRejection::AccountInactive));
        };

        let (_, issued) = self
            .issue_pair(
                &mut tx,
                IssueTokenParams {
                    user_id: user.user_id,
                    email: &user.email,
                    client_id,
                    client,
                    app,
                    origin: SessionOrigin::Rotation {
                        parent_id: row.id,
                        family_id: row.family_id,
                        authenticated_at,
                    },
                    access,
                },
            )
            .await?;
        tx.commit().await?;

        Ok(Ok(issued))
    }

    pub async fn revoke_family(
        &self,
        conn: &mut PgConnection,
        family_id: Uuid,
        reason: RevokeReason,
    ) -> Result<(), AppError> {
        sqlx::query!(
            r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
               WHERE family_id = $2 AND revoked_at IS NULL"#,
            reason,
            family_id,
        )
        .execute(&mut *conn)
        .await?;

        Ok(())
    }

    /// Ends one of the user's own sessions. `false` when no live session of
    /// theirs has that id.
    pub async fn revoke_own_session(
        &self,
        conn: &mut PgConnection,
        user_id: Uuid,
        family_id: Uuid,
        reason: RevokeReason,
    ) -> Result<bool, AppError> {
        let revoked = sqlx::query!(
            r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
               WHERE family_id = $2 AND user_id = $3 AND revoked_at IS NULL"#,
            reason,
            family_id,
            user_id,
        )
        .execute(&mut *conn)
        .await?
        .rows_affected()
            > 0;

        Ok(revoked)
    }

    /// Ends the session a refresh token belongs to, if it was issued to
    /// `client_id` (RFC 7009 section 2.1); a token of another client is left
    /// alone without saying so.
    pub async fn revoke_client_family(
        &self,
        conn: &mut PgConnection,
        token: &str,
        client_id: &str,
        reason: RevokeReason,
    ) -> Result<(), AppError> {
        sqlx::query!(
            r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
               WHERE revoked_at IS NULL
                 AND family_id = (SELECT family_id FROM refresh_tokens
                                  WHERE token_hash = $2 AND client_id = $3)"#,
            reason,
            hash_token(token),
            client_id,
        )
        .execute(&mut *conn)
        .await?;

        Ok(())
    }

    pub async fn revoke_all_for_user(
        &self,
        conn: &mut PgConnection,
        user_id: Uuid,
        reason: RevokeReason,
        except_family: Option<Uuid>,
    ) -> Result<(), AppError> {
        sqlx::query!(
            r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
               WHERE user_id = $2 AND revoked_at IS NULL
                 AND family_id IS DISTINCT FROM $3"#,
            reason,
            user_id,
            except_family,
        )
        .execute(&mut *conn)
        .await?;

        Ok(())
    }

    /// The sessions of the Olauda apps; connected assistants are listed on
    /// their own (`crate::agents`).
    pub async fn list_active_sessions(&self, user_id: Uuid) -> Result<Vec<SessionInfo>, AppError> {
        let rows = sqlx::query!(
            r#"SELECT DISTINCT ON (family_id)
                      family_id, issued_at, last_used_at, user_agent,
                      host(ip_address) as ip_address, client_id,
                      app_platform AS "app_platform: AppPlatform", app_version
               FROM refresh_tokens
               WHERE user_id = $1
                 AND client_id = ANY($2)
                 AND revoked_at IS NULL
                 AND used_at IS NULL
                 AND expires_at > now()
               ORDER BY family_id, last_used_at DESC"#,
            user_id,
            &FIRST_PARTY_CLIENT_IDS as &[&str],
        )
        .fetch_all(&self.db)
        .await?;

        let mut rows = rows;
        rows.sort_by_key(|r| std::cmp::Reverse(r.last_used_at));

        // Sessions of one network share an address, which is looked up once.
        // Each lookup may take up to its timeout, so they run side by side
        // instead of adding up across the addresses.
        let addresses: HashSet<&str> = rows
            .iter()
            .filter_map(|row| row.ip_address.as_deref())
            .collect();
        let locations: HashMap<&str, IpLocation> =
            join_all(addresses.into_iter().map(|ip| async move {
                self.geoip.locate(ip).await.map(|location| (ip, location))
            }))
            .await
            .into_iter()
            .flatten()
            .collect();

        let sessions = rows
            .iter()
            .map(|row| SessionInfo {
                family_id: row.family_id,
                issued_at: row.issued_at,
                last_used_at: row.last_used_at,
                user_agent: row.user_agent.clone(),
                ip_address: row.ip_address.clone(),
                location: row
                    .ip_address
                    .as_deref()
                    .and_then(|ip| locations.get(ip).cloned()),
                app: (row.client_id == NATIVE_CLIENT_ID).then(|| SessionApp {
                    platform: row
                        .app_platform
                        .unwrap_or_else(|| AppPlatform::of_user_agent(row.user_agent.as_deref())),
                    version: row.app_version.clone(),
                }),
            })
            .collect();

        Ok(sessions)
    }
}

/// Who an access token speaks for, in which session.
struct SignedSession<'a> {
    user_id: Uuid,
    email: &'a str,
    client_id: &'a str,
    session_id: Uuid,
    authenticated_at: DateTime<Utc>,
}

#[derive(Debug)]
struct ActiveUser {
    user_id: Uuid,
    email: String,
}

/// A deleted or banned user gets no new tokens.
async fn load_active_user<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> Result<Option<ActiveUser>, AppError> {
    Ok(sqlx::query_as!(
        ActiveUser,
        r#"SELECT id AS user_id, email FROM accounts WHERE id = $1 AND NOT suspended"#,
        user_id
    )
    .fetch_optional(db)
    .await?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn consumed_token(used_ago: chrono::TimeDelta, revoked: bool) -> RefreshTokenRow {
        let now = Utc::now();
        RefreshTokenRow {
            id: Uuid::new_v4(),
            user_id: Uuid::new_v4(),
            client_id: "client".to_owned(),
            family_id: Uuid::new_v4(),
            used_at: Some(now - used_ago),
            revoked_at: revoked.then_some(now),
            expires_at: now + chrono_ttl(REFRESH_TOKEN_TTL),
            authenticated_at: now - chrono::TimeDelta::days(1),
        }
    }

    #[test]
    fn a_parallel_refresh_within_the_grace_window_is_no_replay() {
        let token = consumed_token(chrono::TimeDelta::seconds(1), false);
        assert_eq!(token.replay_rejection(), None);
    }

    #[test]
    fn a_replay_after_the_grace_window_counts_as_reuse() {
        let late = chrono_ttl(REFRESH_REUSE_GRACE) + chrono::TimeDelta::seconds(1);
        let token = consumed_token(late, false);
        assert_eq!(token.replay_rejection(), Some(RefreshRejection::Reused));
    }

    #[test]
    fn a_revoked_token_is_refused_even_within_the_grace_window() {
        let token = consumed_token(chrono::TimeDelta::seconds(1), true);
        assert_eq!(token.replay_rejection(), Some(RefreshRejection::Revoked));
    }
}
