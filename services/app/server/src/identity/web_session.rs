//! The web app's sessions, kept by the API as its backend (the BFF).
//!
//! The browser holds an opaque, host-only cookie. The tokens the
//! authorization server issued stay here: the access token to verify each
//! request with, the refresh token (sealed) to renew it, and the ID token to
//! name the session at sign-out. Deleting the row ends the session at once.

use super::client::{RefreshFailure, TokenResponse};
use crate::{
    common::client::ClientInfo,
    config::{SESSION_COOKIE, WEB_SESSION_TTL, chrono_ttl},
    error::{AppError, AppResult},
    state::AppState,
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::{DateTime, TimeDelta, Utc};
use sha2::{Digest, Sha256};
use sqlx::{PgExecutor, PgPool};
use std::time::Duration;
use uuid::Uuid;

/// A refresh that finds the access token renewed this recently was beaten to
/// it by a parallel one (another tab, a request racing the same expiry) and
/// leaves it as it is.
const RENEWED_RECENTLY: TimeDelta = TimeDelta::seconds(30);

/// The access token of the session the cookie names, with the user it was
/// issued to.
pub struct StoredSession {
    pub id: Uuid,
    pub user_id: Uuid,
    pub access_token: String,
}

/// What a sign-out hands back to the authorization server.
pub struct EndedSession {
    pub refresh_token: Option<String>,
    pub id_token: String,
}

pub fn cookie_token(jar: &CookieJar) -> Option<&str> {
    jar.get(SESSION_COOKIE)
        .map(Cookie::value)
        .filter(|token| !token.is_empty())
}

/// Starts a session for tokens a sign-in was just redeemed for.
pub async fn start(
    state: &AppState,
    user_id: Uuid,
    family_id: Uuid,
    tokens: &TokenResponse,
) -> AppResult<Cookie<'static>> {
    let refresh_token = tokens
        .refresh_token
        .as_deref()
        .ok_or_else(|| AppError::internal("The sign-in came back without a refresh token"))?;
    let id_token = tokens
        .id_token
        .as_deref()
        .ok_or_else(|| AppError::internal("The sign-in came back without an ID token"))?;

    let token = random_token();

    sqlx::query!(
        r#"INSERT INTO web_sessions
               (token_hash, user_id, family_id, access_token, access_expires_at, refresh_token,
                id_token, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)"#,
        hash(&token),
        user_id,
        family_id,
        tokens.access_token,
        expiry(tokens.expires_in),
        state.sessions.seal(refresh_token.as_bytes()),
        id_token,
        Utc::now() + chrono_ttl(WEB_SESSION_TTL),
    )
    .execute(&state.db)
    .await?;

    Ok(cookie(token))
}

pub async fn find(db: &PgPool, token: &str) -> AppResult<Option<StoredSession>> {
    let session = sqlx::query_as!(
        StoredSession,
        r#"SELECT id, user_id, access_token
           FROM web_sessions
           WHERE token_hash = $1 AND expires_at > now()"#,
        hash(token)
    )
    .fetch_optional(db)
    .await?;

    Ok(session)
}

/// Renews the session's access token at the authorization server. The row
/// stays locked while it does, so parallel refreshes of one session wait
/// for the first instead of rotating the refresh token twice.
pub async fn refresh(state: &AppState, token: &str, client: &ClientInfo) -> AppResult<()> {
    let mut tx = state.db.begin().await?;

    let session = sqlx::query!(
        r#"SELECT id, refresh_token, access_expires_at
           FROM web_sessions
           WHERE token_hash = $1 AND expires_at > now()
           FOR UPDATE"#,
        hash(token)
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AppError::Unauthorized("Session expired.".into()))?;

    let lifetime = chrono_ttl(crate::common::tokens::ACCESS_TOKEN_TTL);
    if session.access_expires_at - lifetime + RENEWED_RECENTLY > Utc::now() {
        return Ok(());
    }

    let refresh_token = open_refresh_token(state, &session.refresh_token)
        .ok_or_else(|| AppError::internal("A web session's refresh token does not open"))?;

    let renewed = match state.auth_server.refresh(&refresh_token, client).await {
        Ok(renewed) => renewed,
        Err(RefreshFailure::Ended) => {
            sqlx::query!(r#"DELETE FROM web_sessions WHERE id = $1"#, session.id)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;
            tracing::info!("Refresh rejected by the authorization server, the user is signed out");
            return Err(AppError::Unauthorized("Session expired.".into()));
        }
        Err(RefreshFailure::Unavailable(error)) => return Err(error),
    };

    // The authorization server rotates the refresh token on every use.
    let rotated = renewed.refresh_token.as_deref().unwrap_or(&refresh_token);
    sqlx::query!(
        r#"UPDATE web_sessions
           SET access_token = $2, access_expires_at = $3, refresh_token = $4, expires_at = $5
           WHERE id = $1"#,
        session.id,
        renewed.access_token,
        expiry(renewed.expires_in),
        state.sessions.seal(rotated.as_bytes()),
        Utc::now() + chrono_ttl(WEB_SESSION_TTL),
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

/// Ends the session the cookie names and returns what the authorization
/// server needs to end its side.
pub async fn end(state: &AppState, token: &str) -> AppResult<Option<EndedSession>> {
    let ended = sqlx::query!(
        r#"DELETE FROM web_sessions WHERE token_hash = $1 RETURNING refresh_token, id_token"#,
        hash(token)
    )
    .fetch_optional(&state.db)
    .await?;

    Ok(ended.map(|row| EndedSession {
        refresh_token: open_refresh_token(state, &row.refresh_token),
        id_token: row.id_token,
    }))
}

/// Ends the web sessions of the user, or all but the authorization server's
/// session `keep`, once the authorization server ended theirs: signing out
/// everywhere, a new password, a ban.
pub async fn end_for_user<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    keep: Option<Uuid>,
) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM web_sessions WHERE user_id = $1 AND family_id IS DISTINCT FROM $2"#,
        user_id,
        keep
    )
    .execute(db)
    .await?;

    Ok(())
}

/// Ends the web session of one of the authorization server's sessions.
pub async fn end_family<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    family_id: Uuid,
) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM web_sessions WHERE user_id = $1 AND family_id = $2"#,
        user_id,
        family_id
    )
    .execute(db)
    .await?;

    Ok(())
}

fn open_refresh_token(state: &AppState, sealed: &str) -> Option<String> {
    let bytes = state.sessions.open(sealed)?;
    String::from_utf8(bytes).ok()
}

pub fn cookie(value: String) -> Cookie<'static> {
    // Lax: the session comes along when a link from an email or another site
    // opens the app, which then calls the API.
    host_cookie(SESSION_COOKIE, value, WEB_SESSION_TTL, SameSite::Lax)
}

/// A cookie only this host gets and no script can read.
pub(super) fn host_cookie(
    name: &'static str,
    value: String,
    ttl: Duration,
    same_site: SameSite,
) -> Cookie<'static> {
    let mut cookie = Cookie::new(name, value);
    cookie.set_http_only(true);
    cookie.set_secure(true);
    cookie.set_path("/");
    cookie.set_same_site(same_site);
    cookie.set_max_age(cookie::time::Duration::seconds(
        chrono_ttl(ttl).num_seconds(),
    ));
    cookie
}

pub(super) fn random_token() -> String {
    BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

pub fn removal() -> Cookie<'static> {
    let mut c = cookie(String::new());
    c.make_removal();
    c
}

fn expiry(expires_in: u64) -> DateTime<Utc> {
    let lifetime = i64::try_from(expires_in)
        .ok()
        .and_then(TimeDelta::try_seconds)
        .unwrap_or_default();
    Utc::now() + lifetime
}

fn hash(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}
