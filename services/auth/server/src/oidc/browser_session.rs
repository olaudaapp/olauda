//! A browser's sign-in at this server. Its cookie lets `/authorize` hand out
//! codes without showing the sign-in pages again, until it expires, the user
//! signs out at `/logout`, signs in anew, or a session started from it ends
//! (`0005_end_browser_sign_in_with_session.sql`).

use crate::{
    config::{BROWSER_SESSION_COOKIE, BROWSER_SESSION_TTL, chrono_ttl},
    error::AppResult,
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::{DateTime, Utc};
use sha2::{Digest, Sha256};
use sqlx::{PgExecutor, PgPool};
use uuid::Uuid;

/// How a user signed in, as RFC 8176 names the methods (`amr`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AuthMethod {
    Password,
    /// A second factor from an authenticator app or a recovery code.
    OneTimePassword,
    /// A passkey: a hardware-bound key that verified the user.
    Passkey,
    /// Google or Apple vouched for the user.
    Federated,
    /// More than one factor was used.
    MultiFactor,
}

impl AuthMethod {
    pub const fn amr(self) -> &'static str {
        match self {
            Self::Password => "pwd",
            Self::OneTimePassword => "otp",
            Self::Passkey => "hwk",
            Self::Federated => "fed",
            Self::MultiFactor => "mfa",
        }
    }
}

#[derive(Debug, Clone)]
pub struct BrowserSession {
    pub id: Uuid,
    pub user_id: Uuid,
    pub authenticated_at: DateTime<Utc>,
}

/// Starts a session for a user who just signed in at the auth client. Any
/// session the browser held before ends with it.
pub async fn start(
    db: impl PgExecutor<'_>,
    jar: CookieJar,
    user_id: Uuid,
    methods: &[AuthMethod],
) -> AppResult<CookieJar> {
    let token = BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>());
    let amr: Vec<&str> = methods.iter().map(|m| m.amr()).collect();
    let previous = jar
        .get(BROWSER_SESSION_COOKIE)
        .map(|c| hash_token(c.value()))
        .unwrap_or_default();

    sqlx::query!(
        r#"WITH ended AS (DELETE FROM browser_sessions WHERE token_hash = $5)
           INSERT INTO browser_sessions (token_hash, user_id, authenticated_at, methods, expires_at)
           VALUES ($1, $2, now(), $3, $4)"#,
        hash_token(&token),
        user_id,
        &amr as &[&str],
        Utc::now() + chrono_ttl(BROWSER_SESSION_TTL),
        previous,
    )
    .execute(db)
    .await?;

    Ok(jar.add(cookie(token)))
}

/// The browser's live session, if it has one and its account may still
/// sign in.
pub async fn current(db: &PgPool, jar: &CookieJar) -> AppResult<Option<BrowserSession>> {
    let Some(token) = jar.get(BROWSER_SESSION_COOKIE).map(|c| c.value()) else {
        return Ok(None);
    };

    let session = sqlx::query_as!(
        BrowserSession,
        r#"SELECT s.id, s.user_id, s.authenticated_at
           FROM browser_sessions s
           JOIN accounts a ON a.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT a.suspended"#,
        hash_token(token)
    )
    .fetch_optional(db)
    .await?;

    Ok(session)
}

/// Ends the browser's session and clears its cookie.
pub async fn end(db: impl PgExecutor<'_>, jar: CookieJar) -> AppResult<CookieJar> {
    if let Some(token) = jar
        .get(BROWSER_SESSION_COOKIE)
        .map(|c| c.value().to_owned())
    {
        sqlx::query!(
            r#"DELETE FROM browser_sessions WHERE token_hash = $1"#,
            hash_token(&token)
        )
        .execute(db)
        .await?;
    }

    let mut removal = cookie(String::new());
    removal.make_removal();
    Ok(jar.add(removal))
}

/// Ends every browser session of the user, as signing out everywhere or a
/// changed password does.
pub async fn end_all_for_user(db: impl PgExecutor<'_>, user_id: Uuid) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM browser_sessions WHERE user_id = $1"#,
        user_id
    )
    .execute(db)
    .await?;

    Ok(())
}

fn cookie(value: String) -> Cookie<'static> {
    let mut c = Cookie::new(BROWSER_SESSION_COOKIE, value);
    c.set_http_only(true);
    c.set_secure(true);
    c.set_path("/");
    // Lax: the session has to come along when a client sends the browser
    // here with a top-level navigation to `/authorize`.
    c.set_same_site(SameSite::Lax);
    c.set_max_age(cookie::time::Duration::seconds(
        chrono_ttl(BROWSER_SESSION_TTL).num_seconds(),
    ));
    c
}

fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}
