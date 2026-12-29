use crate::{
    account_actions::service::{AccountActionService, ActiveAccountAction},
    auth::sign_in_methods::SignInMethod,
    common::tokens::{self, ACCESS_TOKEN_TYPE, ACCOUNTS_SCOPE, Expected, ServiceClaims},
    config::{MFA_PENDING_COOKIE, REAUTH_WINDOW, chrono_ttl},
    error::{AppError, AppResult},
    internal::dto::{SESSION_HEADER, USER_HEADER},
    state::AppState,
};
use axum::{
    Json,
    extract::{FromRef, FromRequest, FromRequestParts, Request, rejection::JsonRejection},
    http::{header::AUTHORIZATION, request::Parts},
};
use axum_extra::extract::CookieJar;
use chrono::{DateTime, Utc};
use serde::de::DeserializeOwned;
use sqlx::PgPool;
use uuid::Uuid;
use validator::Validate;

/// A client calling the service API with a token this server issued it for
/// itself. Only the API holds one.
#[derive(Debug, Clone, Copy)]
pub struct ServiceCaller;

impl<S> FromRequestParts<S> for ServiceCaller
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let state = AppState::from_ref(state);
        let token = bearer_token(parts).ok_or(AppError::AuthRequired)?;

        let claims: ServiceClaims = tokens::verify(
            token,
            &state.own_keys,
            Expected {
                issuer: &state.config.issuer,
                audience: &state.config.issuer,
                typ: ACCESS_TOKEN_TYPE,
            },
        )
        .map_err(|_| AppError::TokenExpired)?;

        if !claims.has_scope(ACCOUNTS_SCOPE) {
            return Err(AppError::forbidden("The token lacks the accounts scope."));
        }

        Ok(Self)
    }
}

fn bearer_token(parts: &Parts) -> Option<&str> {
    parts
        .headers
        .get(AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

/// The user a service call acts for, in the session the call names. The
/// session is read from the database, so the API cannot act for a session
/// that ended or an account that was suspended, whatever its access token
/// still says.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    /// The session (refresh token family) the user made the request in.
    pub session_id: Uuid,
    /// When the user last proved who they are in this session.
    pub authenticated_at: DateTime<Utc>,
}

impl<S> FromRequestParts<S> for AuthUser
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        ServiceCaller::from_request_parts(parts, state).await?;
        let state = AppState::from_ref(state);

        let header_uuid = |name: &str| {
            parts
                .headers
                .get(name)
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.parse::<Uuid>().ok())
                .ok_or_else(|| AppError::bad_request(format!("Missing or invalid {name}.")))
        };
        let user_id = header_uuid(USER_HEADER)?;
        let session_id = header_uuid(SESSION_HEADER)?;

        // A 401, so the API signs the user out as for any ended session.
        load_session(&state.db, user_id, session_id)
            .await?
            .ok_or(AppError::TokenExpired)
    }
}

/// The user in a live session of theirs, or `None` once it ended or the
/// account was suspended.
pub async fn load_session(
    db: &PgPool,
    user_id: Uuid,
    session_id: Uuid,
) -> AppResult<Option<AuthUser>> {
    let row = sqlx::query!(
        r#"SELECT max(t.authenticated_at) AS "authenticated_at!"
           FROM accounts a
           JOIN refresh_tokens t ON t.user_id = a.id
           WHERE a.id = $1 AND NOT a.suspended
             AND t.family_id = $2 AND t.revoked_at IS NULL AND t.expires_at > now()
           GROUP BY a.id"#,
        user_id,
        session_id
    )
    .fetch_optional(db)
    .await?;

    Ok(row.map(|row| AuthUser {
        user_id,
        session_id,
        authenticated_at: row.authenticated_at,
    }))
}

/// A caller who proved who they are within the last [`REAUTH_WINDOW`], as a
/// sensitive action requires. Signing in counts, so an action taken right
/// after signing in needs no extra step.
#[derive(Debug, Clone)]
pub struct RecentAuth(pub AuthUser);

impl<S> FromRequestParts<S> for RecentAuth
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let user = AuthUser::from_request_parts(parts, state).await?;

        if recent_until(&user).is_none() {
            return Err(AppError::ReauthRequired);
        }

        Ok(Self(user))
    }
}

/// Until when the user's last proof of who they are counts for a sensitive
/// action, or `None` once it lapsed.
pub fn recent_until(user: &AuthUser) -> Option<DateTime<Utc>> {
    let until = user.authenticated_at + chrono_ttl(REAUTH_WINDOW);
    (until > Utc::now()).then_some(until)
}

/// The account action whose page the browser shows, as its cookie names it.
#[derive(Debug, Clone)]
pub struct AccountActionCaller(pub ActiveAccountAction);

impl<S> FromRequestParts<S> for AccountActionCaller
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let jar = CookieJar::from_request_parts(parts, state)
            .await
            .map_err(|_| AppError::AccountActionExpired)?;

        let active = AccountActionService::from_state(&AppState::from_ref(state))
            .active(&jar)
            .await?;

        Ok(Self(active))
    }
}

/// A sign-in at the auth client that passed its first factor and owes the
/// second one.
#[derive(Debug, Clone)]
pub struct MfaPending {
    pub user_id: Uuid,
    pub method: SignInMethod,
    pub expires_at: DateTime<Utc>,
}

impl<S> FromRequestParts<S> for MfaPending
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let app_state = AppState::from_ref(state);

        let jar = CookieJar::from_request_parts(parts, state)
            .await
            .map_err(|_| AppError::MfaChallengeExpired)?;

        let token = jar
            .get(MFA_PENDING_COOKIE)
            .map(|c| c.value().to_owned())
            .ok_or(AppError::MfaChallengeExpired)?;

        let claims = app_state.jwt.verify_mfa_pending(&token)?;

        if claims.purpose != "mfa_pending" {
            return Err(AppError::MfaChallengeExpired);
        }

        let user_id = claims
            .sub
            .parse::<Uuid>()
            .map_err(|_| AppError::MfaChallengeExpired)?;

        let expires_at = i64::try_from(claims.exp)
            .ok()
            .and_then(|exp| DateTime::from_timestamp(exp, 0))
            .ok_or(AppError::MfaChallengeExpired)?;

        Ok(MfaPending {
            user_id,
            method: claims.method,
            expires_at,
        })
    }
}

/// `Json<T>` that runs the DTO's `validate()` before the handler sees it, so
/// handlers never carry validation boilerplate.
pub struct ValidatedJson<T>(pub T);

impl<T, S> FromRequest<S> for ValidatedJson<T>
where
    T: DeserializeOwned + Validate,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(value) = Json::<T>::from_request(req, state)
            .await
            .map_err(|e: JsonRejection| AppError::BadRequest(e.body_text()))?;

        value.validate().map_err(|e| {
            AppError::Validation(e.field_errors().keys().map(ToString::to_string).collect())
        })?;

        Ok(ValidatedJson(value))
    }
}
