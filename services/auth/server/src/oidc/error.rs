//! Errors of the protocol endpoints. OAuth clients read them in the form RFC
//! 6749 section 5.2 fixes (`error`, `error_description`), not as the
//! `ErrorBody` the rest of the server answers with.

use crate::error::AppError;
use axum::{
    Json,
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum OAuthErrorCode {
    InvalidRequest,
    InvalidClient,
    InvalidGrant,
    UnauthorizedClient,
    UnsupportedGrantType,
    InvalidScope,
    /// The `resource` is not one this server issues tokens for (RFC 8707).
    InvalidTarget,
    ServerError,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct OAuthErrorDto {
    pub error: OAuthErrorCode,
    pub error_description: &'static str,
}

#[derive(Debug)]
pub struct OAuthError {
    pub code: OAuthErrorCode,
    pub description: &'static str,
}

impl OAuthError {
    pub const fn new(code: OAuthErrorCode, description: &'static str) -> Self {
        Self { code, description }
    }

    pub const fn invalid_request(description: &'static str) -> Self {
        Self::new(OAuthErrorCode::InvalidRequest, description)
    }

    pub const fn invalid_client() -> Self {
        Self::new(
            OAuthErrorCode::InvalidClient,
            "Client authentication failed.",
        )
    }

    pub const fn invalid_grant() -> Self {
        Self::new(
            OAuthErrorCode::InvalidGrant,
            "The grant is invalid, expired, revoked or was issued to another client.",
        )
    }
}

/// Failures of the server itself answer as `server_error`; whatever they say
/// in detail goes to the log only.
impl From<AppError> for OAuthError {
    fn from(error: AppError) -> Self {
        match error {
            AppError::Internal(e) => tracing::error!("Token endpoint failed: {e:#}"),
            AppError::Database(e) => tracing::error!("Token endpoint failed: {e}"),
            other => tracing::warn!("Token endpoint refused: {other}"),
        }
        Self::new(
            OAuthErrorCode::ServerError,
            "The request could not be served.",
        )
    }
}

impl From<sqlx::Error> for OAuthError {
    fn from(error: sqlx::Error) -> Self {
        AppError::Database(error).into()
    }
}

impl IntoResponse for OAuthError {
    fn into_response(self) -> Response {
        let status = match self.code {
            OAuthErrorCode::InvalidClient => StatusCode::UNAUTHORIZED,
            OAuthErrorCode::ServerError => StatusCode::INTERNAL_SERVER_ERROR,
            _ => StatusCode::BAD_REQUEST,
        };

        let mut response = (
            status,
            Json(OAuthErrorDto {
                error: self.code,
                error_description: self.description,
            }),
        )
            .into_response();
        no_store(&mut response);
        response
    }
}

/// Token responses carry secrets, which no cache may keep (RFC 6749
/// section 5.1).
pub fn no_store(response: &mut Response) {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
}
