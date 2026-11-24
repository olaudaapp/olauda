//! Who is calling the MCP endpoint: an AI assistant with a token the
//! authorization server issued for it, acting for the user who connected it.

use super::limits::{AgentKey, RetryAfter};
use crate::{
    common::{
        error_code::ErrorCode,
        extractors::AuthUser,
        tokens::{AGENT_READ_SCOPE, AGENT_WRITE_SCOPE, AgentAccessClaims},
    },
    error::{AppError, ErrorBody, too_many_requests},
    identity::{ended_sessions, keys::MCP_PATH, users},
    state::AppState,
};
use axum::{
    Json,
    extract::{FromRef, FromRequestParts},
    http::{HeaderValue, StatusCode, header, request::Parts},
    response::{IntoResponse, Response},
};

/// Where an assistant learns how to get a token (RFC 9728).
pub const RESOURCE_METADATA_PATH: &str = "/.well-known/oauth-protected-resource/mcp";

#[derive(Debug, Clone)]
pub struct AgentCaller {
    /// The user the assistant acts for, in the session it was connected in.
    pub user: AuthUser,
    pub client_id: String,
    /// The user agreed that it may change things, not only read them.
    pub may_write: bool,
}

impl AgentCaller {
    pub fn key(&self) -> AgentKey {
        (self.user.user_id, self.client_id.clone())
    }
}

/// Why the endpoint refuses a request before reading it.
#[derive(Debug)]
pub enum AgentRejection {
    /// No token, one for another audience, one of an ended session, or a
    /// user who may no longer act: the assistant refreshes its token, or
    /// asks the user to connect it again.
    Unauthorized {
        resource_metadata: String,
    },
    TooManyRequests(RetryAfter),
    App(AppError),
}

impl<S> FromRequestParts<S> for AgentCaller
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AgentRejection;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let state = AppState::from_ref(state);
        let unauthorized = || AgentRejection::Unauthorized {
            resource_metadata: format!("{}{RESOURCE_METADATA_PATH}", state.config.api_origin),
        };

        let token = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("Bearer "))
            .ok_or_else(unauthorized)?;
        let claims: AgentAccessClaims = state
            .auth_keys
            .verify_agent_access(token)
            .await
            .filter(|claims| claims.has_scope(AGENT_READ_SCOPE))
            .ok_or_else(unauthorized)?;

        let caller = Self {
            user: AuthUser::from_claims(claims.as_access(), None),
            may_write: claims.has_scope(AGENT_WRITE_SCOPE),
            client_id: claims.client_id,
        };

        state
            .agent_limits
            .check_call(&caller.key())
            .map_err(AgentRejection::TooManyRequests)?;

        // A disconnected assistant stops at once, not when its token expires.
        if ended_sessions::has_ended(&state.db, caller.user.session_id)
            .await
            .map_err(AgentRejection::App)?
        {
            return Err(unauthorized());
        }
        match users::admit(&state.db, &state.auth_server, &caller.user).await {
            Ok(()) => Ok(caller),
            Err(AppError::AuthRequired | AppError::TokenExpired) => Err(unauthorized()),
            Err(other) => Err(AgentRejection::App(other)),
        }
    }
}

impl IntoResponse for AgentRejection {
    fn into_response(self) -> Response {
        match self {
            Self::Unauthorized { resource_metadata } => {
                let challenge = format!(
                    r#"Bearer resource_metadata="{resource_metadata}", scope="{AGENT_READ_SCOPE} {AGENT_WRITE_SCOPE}""#
                );
                let mut response = (
                    StatusCode::UNAUTHORIZED,
                    Json(ErrorBody::with_code(
                        "Connect Olauda again to get a new token.",
                        ErrorCode::AuthRequired,
                    )),
                )
                    .into_response();
                if let Ok(value) = HeaderValue::from_str(&challenge) {
                    response
                        .headers_mut()
                        .insert(header::WWW_AUTHENTICATE, value);
                }
                response
            }
            Self::TooManyRequests(RetryAfter(wait)) => too_many_requests(
                "Too many requests. Please try again later.".to_owned(),
                ErrorCode::RateLimited,
                i64::try_from(wait.as_secs().max(1)).unwrap_or(i64::MAX),
            ),
            Self::App(error) => error.into_response(),
        }
    }
}

/// The resource an assistant's tokens are for.
pub fn mcp_resource(state: &AppState) -> String {
    format!("{}{MCP_PATH}", state.config.api_origin)
}
