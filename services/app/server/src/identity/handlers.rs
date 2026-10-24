use super::{dto::*, users, web_session};
use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthServerNotice, AuthUser, OptionalAuth},
        name_generator::generate_user_name,
        role::Role,
        tokens::{self, API_CLIENT_ID, Expected, JWT_TYPE},
    },
    config::{LOGIN_COOKIE, WEB_LOGIN_TTL, chrono_ttl},
    error::{AppError, AppResult},
    identity::client::OnBehalf,
    push,
    realtime::event::{AccountTopic, AdminUserTopic, Notice, publish},
    security_settings::dto::SignInMethods,
    state::AppState,
    user::{
        dto::{CourseSelectionDto, PreferencesDto},
        standing::is_superadmin,
    },
};
use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
    response::Redirect,
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::Utc;
use reqwest::Method;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use url::Url;
use uuid::Uuid;

const SCOPE: &str = "openid email offline_access";

/// A sign-in on its way to the authorization server and back, sealed into a
/// cookie, so nothing about it is stored before the user comes back.
#[derive(Debug, Serialize, Deserialize)]
struct PendingLogin {
    state: String,
    nonce: String,
    code_verifier: String,
    return_to: String,
    expires_at: i64,
}

/// What the ID token of a sign-in has to say.
#[derive(Debug, Deserialize)]
struct IdTokenClaims {
    sub: Uuid,
    sid: Uuid,
    nonce: Option<String>,
}

/// Sends the browser to the authorization server to sign in, and back to the
/// app's `returnTo` afterwards.
#[utoipa::path(
    get,
    path = "/auth/login",
    tag = "auth",
    params(LoginQuery),
    responses((status = 303, description = "Redirect to the authorization server")),
)]
pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<LoginQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    let pending = PendingLogin {
        state: random_token(),
        nonce: random_token(),
        code_verifier: random_token(),
        return_to: safe_return_path(query.return_to.as_deref()).to_owned(),
        expires_at: (Utc::now() + chrono_ttl(WEB_LOGIN_TTL)).timestamp(),
    };

    let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(pending.code_verifier.as_bytes()));
    let mut url = Url::parse(&format!("{}/authorize", state.config.auth.issuer))
        .map_err(|e| AppError::internal(e.to_string()))?;
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("client_id", API_CLIENT_ID)
        .append_pair("redirect_uri", &state.config.redirect_uri())
        .append_pair("scope", SCOPE)
        .append_pair("state", &pending.state)
        .append_pair("nonce", &pending.nonce)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256");
    if query.sign_up {
        url.query_pairs_mut().append_pair("prompt", "create");
    }

    let sealed = state
        .sessions
        .seal(&serde_json::to_vec(&pending).map_err(|e| AppError::internal(e.to_string()))?);

    Ok((jar.add(login_cookie(sealed)), Redirect::to(url.as_str())))
}

/// Where the authorization server returns a sign-in. It redeems the code,
/// starts the web session and opens the app.
#[utoipa::path(
    get,
    path = "/auth/callback",
    tag = "auth",
    params(CallbackQuery),
    responses((status = 303, description = "Redirect into the app")),
)]
pub async fn callback(
    State(state): State<AppState>,
    jar: CookieJar,
    client: ClientInfo,
    Query(query): Query<CallbackQuery>,
) -> (CookieJar, Redirect) {
    let pending = jar
        .get(LOGIN_COOKIE)
        .and_then(|c| state.sessions.open(c.value()))
        .and_then(|bytes| serde_json::from_slice::<PendingLogin>(&bytes).ok());
    let mut removal = login_cookie(String::new());
    removal.make_removal();
    let jar = jar.add(removal);

    match complete_sign_in(&state, pending, &query, &client).await {
        Ok((cookie, return_to)) => (
            jar.add(cookie),
            Redirect::to(&format!("{}{return_to}", state.config.app_origin)),
        ),
        Err(reason) => (
            jar,
            Redirect::to(&format!(
                "{}/?auth=error&reason={reason}",
                state.config.app_origin
            )),
        ),
    }
}

/// The session's cookie and where the app opens, or why the sign-in failed,
/// as the app tells it to the user.
async fn complete_sign_in(
    state: &AppState,
    pending: Option<PendingLogin>,
    query: &CallbackQuery,
    client: &ClientInfo,
) -> Result<(Cookie<'static>, String), &'static str> {
    let pending = pending
        .filter(|p| p.expires_at > Utc::now().timestamp())
        .ok_or("expired")?;

    let state_matches = query
        .state
        .as_deref()
        .is_some_and(|s| bool::from(s.as_bytes().ct_eq(pending.state.as_bytes())));
    // RFC 9207: the code has to come from the authorization server it was
    // asked for, which mix-up attacks would have it not.
    if !state_matches || query.iss.as_deref() != Some(state.config.auth.issuer.as_str()) {
        return Err("invalid_state");
    }
    if query.error.is_some() {
        return Err("access_denied");
    }
    let code = query.code.as_deref().ok_or("invalid_request")?;

    let tokens = state
        .auth_server
        .exchange_code(
            code,
            &pending.code_verifier,
            &state.config.redirect_uri(),
            client,
        )
        .await
        .map_err(|e| {
            tracing::warn!("Sign-in not completed: {e}");
            "server_error"
        })?;

    let claims = state
        .auth_keys
        .verify_access(&tokens.access_token)
        .await
        .ok_or("token_invalid")?;

    let keys = state.auth_keys.current().await;
    let id_token: IdTokenClaims = tokens
        .id_token
        .as_deref()
        .and_then(|token| {
            tokens::verify(
                token,
                &keys,
                Expected {
                    issuer: &state.config.auth.issuer,
                    audience: API_CLIENT_ID,
                    typ: JWT_TYPE,
                },
            )
            .ok()
        })
        .ok_or("token_invalid")?;
    let nonce_matches = id_token.nonce.as_deref() == Some(pending.nonce.as_str());
    if !nonce_matches || id_token.sub != claims.sub || id_token.sid != claims.sid {
        return Err("token_invalid");
    }

    let user = AuthUser {
        user_id: claims.sub,
        email: claims.email.clone(),
        session_id: claims.sid,
        authenticated_at: claims.authenticated_at(),
        expires_at: claims.expires_at(),
        web_session: None,
    };
    users::admit(&state.db, &state.auth_server, &user)
        .await
        .map_err(|e| match e {
            AppError::TokenExpired => "suspended",
            AppError::Shutdown => "shutdown",
            other => {
                tracing::error!("Sign-in not completed: {other}");
                "server_error"
            }
        })?;

    let cookie = web_session::start(state, claims.sub, claims.sid, &tokens)
        .await
        .map_err(|e| {
            tracing::error!(ip = ?client.ip, "Web session not started: {e}");
            "server_error"
        })?;

    Ok((cookie, pending.return_to))
}

/// Renews the web session's access token at the authorization server.
#[utoipa::path(
    post,
    path = "/auth/refresh",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn refresh(
    State(state): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
) -> AppResult<StatusCode> {
    let token = web_session::cookie_token(&jar)
        .ok_or_else(|| AppError::Unauthorized("No session.".into()))?;

    web_session::refresh(&state, token, &client).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Ends the web session here and at the authorization server. The browser
/// goes to the returned URL next, which ends the sign-in there as well.
#[utoipa::path(
    post,
    path = "/auth/logout",
    tag = "auth",
    responses((status = 200, body = LogoutDto)),
)]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<(CookieJar, Json<LogoutDto>)> {
    let ended = match web_session::cookie_token(&jar) {
        Some(token) => web_session::end(&state, token).await?,
        None => None,
    };

    let mut url = Url::parse(&format!("{}/logout", state.config.auth.issuer))
        .map_err(|e| AppError::internal(e.to_string()))?;
    url.query_pairs_mut()
        .append_pair("client_id", API_CLIENT_ID)
        .append_pair(
            "post_logout_redirect_uri",
            &format!("{}/", state.config.app_origin),
        );

    if let Some(ended) = ended {
        // Signing out always clears the cookie, even if the authorization
        // server could not be told; its session then ends at `/logout`.
        if let Some(refresh_token) = &ended.refresh_token
            && let Err(e) = state.auth_server.revoke(refresh_token).await
        {
            tracing::warn!("Session not revoked at sign-out: {e}");
        }
        url.query_pairs_mut()
            .append_pair("id_token_hint", &ended.id_token);
    }

    Ok((
        jar.add(web_session::removal()),
        Json(LogoutDto {
            logout_url: url.into(),
        }),
    ))
}

/// The signed-in user, or `null` without a session.
#[utoipa::path(
    get,
    path = "/auth/me",
    tag = "auth",
    responses((status = 200, body = Option<CurrentUserDto>)),
)]
pub async fn get_me(
    State(state): State<AppState>,
    client: ClientInfo,
    OptionalAuth(user): OptionalAuth,
) -> AppResult<Json<Option<CurrentUserDto>>> {
    let Some(user) = user else {
        return Ok(Json(None));
    };

    let row = sqlx::query!(
        r#"SELECT id, email, personalized, preferences FROM users WHERE id = $1"#,
        user.user_id
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::TokenExpired)?;

    let courses = sqlx::query_as!(
        CourseSelectionDto,
        r#"SELECT subject_id, course_id FROM user_courses WHERE user_id = $1"#,
        user.user_id
    )
    .fetch_all(&state.db);
    let methods = state.auth_server.call::<(), SignInMethods>(
        Method::GET,
        "/auth/sign-in-methods",
        Some(OnBehalf {
            user_id: user.user_id,
            session_id: user.session_id,
            client: &client,
        }),
        None,
    );
    let (courses, methods, superadmin) = tokio::try_join!(
        async { courses.await.map_err(AppError::from) },
        methods,
        is_superadmin(&state.db, user.user_id),
    )?;

    Ok(Json(Some(CurrentUserDto {
        username: generate_user_name(&row.id.to_string()),
        id: row.id,
        email: row.email,
        role: if superadmin {
            Role::Superadmin
        } else {
            Role::User
        },
        courses,
        personalized: row.personalized,
        mfa_enabled: methods.two_factor,
        has_password: methods.password,
        preferences: PreferencesDto::from_stored(row.preferences),
    })))
}

fn login_cookie(value: String) -> Cookie<'static> {
    let mut c = Cookie::new(LOGIN_COOKIE, value);
    c.set_http_only(true);
    c.set_secure(true);
    c.set_path("/");
    // Lax: the browser comes back from the authorization server with a
    // top-level navigation.
    c.set_same_site(SameSite::Lax);
    c.set_max_age(cookie::time::Duration::seconds(
        chrono_ttl(WEB_LOGIN_TTL).num_seconds(),
    ));
    c
}

fn random_token() -> String {
    BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

/// A path within the app; anything that could lead elsewhere (`//host`,
/// `/\\host`, a full URL) opens the app's start page instead.
fn safe_return_path(path: Option<&str>) -> &str {
    match path {
        Some(path)
            if path.starts_with('/')
                && !path.starts_with("//")
                && !path.contains('\\')
                && !path.chars().any(char::is_control) =>
        {
            path
        }
        _ => "/",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_paths_within_the_app_are_returned_to() {
        assert_eq!(
            safe_return_path(Some("/groups/1?tab=tasks")),
            "/groups/1?tab=tasks"
        );
        assert_eq!(safe_return_path(Some("//evil.example")), "/");
        assert_eq!(safe_return_path(Some("/\\evil.example")), "/");
        assert_eq!(safe_return_path(Some("https://evil.example")), "/");
        assert_eq!(safe_return_path(Some("/a\nb")), "/");
        assert_eq!(safe_return_path(None), "/");
    }
}

/// Sessions that started or ended at the authorization server, by sign-in,
/// sign-out, revocation or a password reset. The web sessions among the ended
/// ones end here as well, their devices receive no more notifications, and
/// every open screen of the account updates.
#[utoipa::path(
    post,
    path = "/internal/auth-notices",
    tag = "internal",
    responses((status = 204), (status = 401)),
)]
pub async fn receive_session_notice(
    State(state): State<AppState>,
    AuthServerNotice(notice): AuthServerNotice,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    for change in &notice.changes {
        for &session in &change.ended_sessions {
            web_session::end_family(&mut *tx, change.user_id, session).await?;
        }
        push::devices::forget_sessions(&mut *tx, &change.ended_sessions).await?;
        // After the sessions ended, so open streams recheck an ended one.
        publish(
            &mut *tx,
            [
                Notice::account(change.user_id, AccountTopic::Security),
                Notice::admin_user(change.user_id, AdminUserTopic::Sessions),
            ],
        )
        .await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
