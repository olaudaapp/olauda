pub use crate::common::error_code::ErrorCode;
use axum::{
    Json,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::Serialize;
use thiserror::Error;
use utoipa::ToSchema;

const UNEXPECTED: &str = "An unexpected error occurred.";

#[derive(Debug, Error)]
pub enum AppError {
    #[error("{0}")]
    BadRequest(String),

    #[error("Validation error")]
    Validation(Vec<String>),

    #[error("{0}")]
    Unauthorized(String),

    #[error("Authentication required.")]
    AuthRequired,

    #[error("Access token is invalid or has expired.")]
    TokenExpired,

    /// The second-factor challenge is missing, expired or invalid. Every case
    /// means the same to the client: the sign-in has to start over.
    #[error("Two-factor sign-in has expired. Please sign in again.")]
    MfaChallengeExpired,

    /// Too many wrong passwords at sign-in in a row; the password accepts none
    /// until the lock ends, while passkeys, Google and a reset still work.
    #[error("Too many incorrect passwords. Please try again later.")]
    LoginLocked { retry_after: chrono::TimeDelta },

    /// Too many wrong second-factor codes in a row; the factor accepts none
    /// until the lock ends.
    #[error("Too many incorrect codes. Please try again later.")]
    MfaLocked { retry_after: chrono::TimeDelta },

    /// The address received as many emailed codes as it may for now.
    #[error("Too many codes requested. Please try again later.")]
    EmailCodeThrottled { retry_after: chrono::TimeDelta },

    #[error("{0}")]
    Passkey(PasskeyFailure),

    #[error("{0}")]
    Auth(AuthFailure),

    /// The action needs a recent sign-in; the client confirms who the user is
    /// and repeats the request.
    #[error("Please confirm it's you to continue.")]
    ReauthRequired,

    /// The page of an account action outlived it, or the session it was
    /// started in ended; the user starts the action again in the app.
    #[error("This page has expired. Please start again in the app.")]
    AccountActionExpired,

    /// Too many wrong passwords while confirming an action.
    #[error("Too many incorrect attempts. Please try again later.")]
    ReauthLocked { retry_after: chrono::TimeDelta },

    /// A superadmin paused sign-ups.
    #[error("Sign-ups are paused.")]
    RegistrationPaused,

    /// A superadmin blocked the network the request comes from.
    #[error("Signing in from this network is blocked.")]
    NetworkBlocked,

    #[error("{0}")]
    Forbidden(String),

    #[error("{0}")]
    NotFound(String),

    #[error("{UNEXPECTED}")]
    Internal(#[from] anyhow::Error),

    #[error("Database error.")]
    Database(#[from] sqlx::Error),
}

impl AppError {
    pub fn bad_request(msg: impl Into<String>) -> Self {
        Self::BadRequest(msg.into())
    }

    pub fn forbidden(msg: impl Into<String>) -> Self {
        Self::Forbidden(msg.into())
    }

    pub fn not_found(msg: impl Into<String>) -> Self {
        Self::NotFound(msg.into())
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self::Internal(anyhow::anyhow!(msg.into()))
    }
}

/// The body of every error response. `error` is English and meant for
/// debugging; clients explain a failure by its `code`.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ErrorBody {
    pub error: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<ErrorCode>,
    /// Seconds until a refused action may be tried again.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry_after: Option<i64>,
    /// The fields that failed validation.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<String>>,
}

impl ErrorBody {
    pub fn new(error: impl Into<String>) -> Self {
        Self {
            error: error.into(),
            code: None,
            retry_after: None,
            fields: None,
        }
    }

    pub fn with_code(error: impl Into<String>, code: ErrorCode) -> Self {
        Self {
            code: Some(code),
            ..Self::new(error)
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let message = self.to_string();
        let coded = |status, code| (status, ErrorBody::with_code(message.clone(), code));

        let (status, body) = match self {
            AppError::BadRequest(_) => (StatusCode::BAD_REQUEST, ErrorBody::new(message)),
            AppError::Validation(fields) => (
                StatusCode::BAD_REQUEST,
                ErrorBody {
                    fields: Some(fields),
                    ..ErrorBody::new(message)
                },
            ),
            AppError::Unauthorized(_) => (StatusCode::UNAUTHORIZED, ErrorBody::new(message)),
            AppError::AuthRequired | AppError::TokenExpired => {
                coded(StatusCode::UNAUTHORIZED, ErrorCode::AuthRequired)
            }
            AppError::MfaChallengeExpired => {
                coded(StatusCode::UNAUTHORIZED, ErrorCode::MfaChallengeExpired)
            }
            AppError::LoginLocked { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::LoginLocked,
                    whole_seconds(retry_after),
                );
            }
            AppError::MfaLocked { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::MfaLocked,
                    whole_seconds(retry_after),
                );
            }
            AppError::EmailCodeThrottled { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::EmailCodeThrottled,
                    whole_seconds(retry_after),
                );
            }
            AppError::Passkey(failure) => coded(failure.status(), failure.code()),
            AppError::Auth(failure) => coded(failure.status(), failure.code()),
            // A 403, not a 401: the session is valid, and a 401 would send the
            // client to refresh it instead of asking the user to confirm.
            AppError::ReauthRequired => coded(StatusCode::FORBIDDEN, ErrorCode::ReauthRequired),
            AppError::AccountActionExpired => {
                coded(StatusCode::GONE, ErrorCode::AccountActionExpired)
            }
            AppError::ReauthLocked { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::ReauthLocked,
                    whole_seconds(retry_after),
                );
            }
            AppError::RegistrationPaused => {
                coded(StatusCode::FORBIDDEN, ErrorCode::RegistrationPaused)
            }
            AppError::NetworkBlocked => coded(StatusCode::FORBIDDEN, ErrorCode::NetworkBlocked),
            AppError::Forbidden(_) => (StatusCode::FORBIDDEN, ErrorBody::new(message)),
            AppError::NotFound(_) => (StatusCode::NOT_FOUND, ErrorBody::new(message)),
            AppError::Internal(e) => {
                tracing::error!("Internal error: {e:#}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    ErrorBody::new(UNEXPECTED),
                )
            }
            AppError::Database(e) => {
                tracing::error!("Database error: {e}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    ErrorBody::new(UNEXPECTED),
                )
            }
        };

        (status, Json(body)).into_response()
    }
}

/// A 429 that tells the client how many seconds to wait before trying again.
pub fn too_many_requests(message: String, code: ErrorCode, secs: i64) -> Response {
    (
        StatusCode::TOO_MANY_REQUESTS,
        [(header::RETRY_AFTER, secs.to_string())],
        Json(ErrorBody {
            retry_after: Some(secs),
            ..ErrorBody::with_code(message, code)
        }),
    )
        .into_response()
}

/// Rounded up, so a client that waits exactly this long is never refused again.
fn whole_seconds(delta: chrono::TimeDelta) -> i64 {
    (delta.num_milliseconds().max(0) + 999) / 1000
}

/// Why a passkey registration or sign-in was refused. Each case has its own
/// code, so the client can explain it in the user's language.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum PasskeyFailure {
    /// The ceremony is unknown, already answered or past its deadline; the
    /// client has to start a new one.
    #[error("The passkey request has expired. Please try again.")]
    ChallengeExpired,

    /// No account holds the credential, e.g. because its passkey was removed
    /// from the account but not from the device.
    #[error("This passkey is not registered.")]
    UnknownCredential,

    #[error("The passkey could not be verified.")]
    SignInRejected,

    #[error("The passkey could not be registered.")]
    RegistrationRejected,

    #[error("This passkey is already registered.")]
    AlreadyRegistered,

    #[error("You have reached the maximum number of passkeys.")]
    LimitReached,
}

impl PasskeyFailure {
    // Failed registrations come from a signed-in user, who must not be sent
    // to refresh their session, so only sign-in failures are a 401.
    fn status(self) -> StatusCode {
        match self {
            Self::UnknownCredential | Self::SignInRejected => StatusCode::UNAUTHORIZED,
            Self::AlreadyRegistered => StatusCode::CONFLICT,
            Self::ChallengeExpired | Self::RegistrationRejected | Self::LimitReached => {
                StatusCode::BAD_REQUEST
            }
        }
    }

    fn code(self) -> ErrorCode {
        match self {
            Self::ChallengeExpired => ErrorCode::PasskeyChallengeExpired,
            Self::UnknownCredential => ErrorCode::PasskeyUnknown,
            Self::SignInRejected => ErrorCode::PasskeyRejected,
            Self::RegistrationRejected => ErrorCode::PasskeyRegistrationRejected,
            Self::AlreadyRegistered => ErrorCode::PasskeyAlreadyRegistered,
            Self::LimitReached => ErrorCode::PasskeyLimitReached,
        }
    }
}

impl From<PasskeyFailure> for AppError {
    fn from(failure: PasskeyFailure) -> Self {
        Self::Passkey(failure)
    }
}

/// Why signing in, or confirming an action, was refused. Each case has its own
/// code, so the client can explain it in the user's language.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum AuthFailure {
    #[error("Invalid credentials.")]
    InvalidCredentials,

    /// The credentials are right, but a superadmin banned the account.
    #[error("Your account has been suspended.")]
    AccountSuspended,

    /// A signed-in user confirming an action entered the wrong password.
    #[error("The password is incorrect.")]
    IncorrectPassword,

    /// A confirmed account already uses the address.
    #[error("Email address is already registered.")]
    EmailAlreadyRegistered,

    #[error("That is already the address of your account.")]
    EmailUnchanged,

    /// The account exists but its email address was never confirmed.
    #[error("Please verify your email address first.")]
    EmailNotVerified,

    /// The account has two-factor authentication on, and no code was sent.
    #[error("A two-factor code is required.")]
    SecondFactorRequired,

    #[error("The code is incorrect.")]
    InvalidSecondFactor,

    /// The emailed code took too many wrong guesses and was used up; only a
    /// new code can continue.
    #[error("Too many attempts. Please request a new code.")]
    EmailCodeExhausted,

    /// The change would leave the account without any way to sign in.
    #[error("Your account needs at least one other way to sign in.")]
    LastSignInMethod,
}

impl AuthFailure {
    // Failures while confirming an action come from a signed-in user, who must
    // not be sent to refresh their session, so only sign-in failures are a 401.
    fn status(self) -> StatusCode {
        match self {
            Self::InvalidCredentials | Self::EmailNotVerified => StatusCode::UNAUTHORIZED,
            Self::AccountSuspended => StatusCode::FORBIDDEN,
            Self::IncorrectPassword
            | Self::SecondFactorRequired
            | Self::InvalidSecondFactor
            | Self::EmailCodeExhausted
            | Self::EmailUnchanged => StatusCode::BAD_REQUEST,
            Self::EmailAlreadyRegistered | Self::LastSignInMethod => StatusCode::CONFLICT,
        }
    }

    fn code(self) -> ErrorCode {
        match self {
            Self::InvalidCredentials => ErrorCode::InvalidCredentials,
            Self::AccountSuspended => ErrorCode::AccountSuspended,
            Self::IncorrectPassword => ErrorCode::IncorrectPassword,
            Self::EmailAlreadyRegistered => ErrorCode::EmailAlreadyRegistered,
            Self::EmailUnchanged => ErrorCode::EmailUnchanged,
            Self::EmailNotVerified => ErrorCode::EmailNotVerified,
            Self::SecondFactorRequired => ErrorCode::SecondFactorRequired,
            Self::InvalidSecondFactor => ErrorCode::InvalidSecondFactor,
            Self::EmailCodeExhausted => ErrorCode::EmailCodeExhausted,
            Self::LastSignInMethod => ErrorCode::LastSignInMethod,
        }
    }
}

impl From<AuthFailure> for AppError {
    fn from(failure: AuthFailure) -> Self {
        Self::Auth(failure)
    }
}

pub type AppResult<T> = Result<T, AppError>;
