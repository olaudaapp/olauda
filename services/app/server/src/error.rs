pub use crate::common::error_code::ErrorCode;
use crate::items::dto::ItemDto;
use axum::{
    Json,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::Serialize;
use thiserror::Error;
use utoipa::ToSchema;
use uuid::Uuid;

const UNEXPECTED: &str = "An unexpected error occurred.";

/// Streams end only when their visitor leaves, so a slot rarely frees up
/// sooner than this.
const STREAM_RETRY_SECS: i64 = 30;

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

    /// A superadmin shut the platform down, which admits nobody
    /// but superadmins.
    #[error("The platform is shut down.")]
    Shutdown,

    /// The native app is older than the oldest version the API serves.
    #[error("This version of the app is no longer supported. Please update it.")]
    ClientOutdated,

    /// The authorization server refused what the API passed on for the user;
    /// its answer goes back to the client as it came.
    #[error("{}", reply.error)]
    Forwarded {
        status: StatusCode,
        reply: crate::common::error_code::ErrorReply,
    },

    /// The invite link is unknown, expired, used, revoked, or its group is
    /// banned. The cases share one answer, so a link reveals nothing about
    /// why it no longer opens.
    #[error("Invalid or expired invite token.")]
    InvalidInvite,

    /// The visitor's network holds as many event streams open as it may.
    #[error("Too many open event streams. Please try again later.")]
    TooManyStreams,

    /// The user tried to join a group that banned them.
    #[error("You have been banned from this group.")]
    BannedFromGroup,

    /// A superadmin banned the whole group, so its members cannot open it.
    #[error("This group has been banned.")]
    GroupBanned { group_id: Uuid },

    /// A moderator muted the caller, who can still read the group but not
    /// change anything in it.
    #[error("You are muted in this group.")]
    MutedInGroup { group_id: Uuid },

    /// A superadmin tried to block the network their own request comes
    /// from, which would lock them out.
    #[error("Your own network can't be blocked.")]
    OwnNetwork,

    /// The user owns a group, so their account can't be deleted yet.
    #[error("You own a group. Transfer or delete it before deleting your account.")]
    OwnsGroup,

    #[error("{0}")]
    Forbidden(String),

    #[error("{0}")]
    NotFound(String),

    #[error("The file is larger than {max_bytes} bytes.")]
    FileTooLarge { max_bytes: u64 },

    #[error("Only images, PDFs and Word, PowerPoint or Excel documents can be uploaded.")]
    UnsupportedFile,

    /// The request would hand content to Google Gemini, which the member
    /// has not allowed in their settings.
    #[error("Processing by Google Gemini is not allowed in your settings.")]
    AiProcessingNotAllowed,

    /// Automated content screening refused the file at high confidence.
    #[error("This file violates content guidelines and cannot be uploaded.")]
    MediaBlocked,

    /// The upload to attach or set as a picture is not the caller's, has
    /// expired or is already in use; the client uploads the file again.
    #[error("The upload is invalid, expired or already in use.")]
    UploadUnavailable,

    /// The caller hit a per-action rate limit (such as paid AI generation).
    #[error("Too many requests. Please try again later.")]
    RateLimited { retry_after: chrono::TimeDelta },

    /// The caller has uploaded as much as their quota allows for now.
    #[error("Too many files uploaded. Please try again later.")]
    UploadQuotaExceeded { retry_after: chrono::TimeDelta },

    #[error("A task like this one already exists.")]
    DuplicateItem(Box<ItemDto>),

    /// The written exams that already are as many as the group allows the same
    /// students on that day.
    #[error(
        "The same students already have as many written exams on this day as the group allows."
    )]
    ExamConflict(Vec<ItemDto>),

    /// Someone else changed what the caller edited since they opened it. A
    /// task comes as it is now.
    #[error("Someone else changed this in the meantime.")]
    EditConflict(Option<Box<ItemDto>>),

    #[error("{0}")]
    NameTaken(String),

    /// A service this server relies on failed; `code` tells the client which
    /// failure it was, so it can say what needs fixing.
    #[error("{message}")]
    Upstream {
        code: ErrorCode,
        message: &'static str,
    },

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

    /// Those outside a group get the same answer as for a missing or malformed
    /// id, so group ids cannot be probed for existence.
    pub fn group_not_found() -> Self {
        Self::not_found("Group not found.")
    }

    pub fn gemini_not_configured() -> Self {
        Self::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        }
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self::Internal(anyhow::anyhow!(msg.into()))
    }

    /// Turns a unique violation into [`AppError::NameTaken`] so a racing
    /// duplicate gets the same answer as one caught upfront.
    pub fn name_taken_on_conflict(err: sqlx::Error, msg: &str) -> Self {
        match err.as_database_error() {
            Some(db) if db.is_unique_violation() => Self::NameTaken(msg.to_owned()),
            _ => Self::Database(err),
        }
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
    /// The group a ban or mute applies to, so a client with several groups
    /// open knows which one is affected.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub group_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_bytes: Option<u64>,
    /// The fields that failed validation.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<String>>,
    /// The task a new one would duplicate.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duplicate: Option<Box<ItemDto>>,
    /// The written exam that leaves no room for a new one on its day.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub conflict: Option<Box<ItemDto>>,
    /// The written exams besides `conflict`, where the group allows several
    /// a day.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_conflicts: Option<Vec<ItemDto>>,
    /// The edited task as someone else has saved it meanwhile.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current: Option<Box<ItemDto>>,
}

impl ErrorBody {
    pub fn new(error: impl Into<String>) -> Self {
        Self {
            error: error.into(),
            code: None,
            retry_after: None,
            group_id: None,
            max_bytes: None,
            fields: None,
            duplicate: None,
            conflict: None,
            other_conflicts: None,
            current: None,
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
            // A 503, not a 401: the session stays valid through shutdown,
            // and a 401 would send the client to refresh it and then sign out.
            AppError::Shutdown => coded(StatusCode::SERVICE_UNAVAILABLE, ErrorCode::Shutdown),
            AppError::ClientOutdated => {
                coded(StatusCode::UPGRADE_REQUIRED, ErrorCode::ClientOutdated)
            }
            AppError::Forwarded { status, reply } => {
                return forwarded_response(status, reply);
            }
            AppError::InvalidInvite => coded(StatusCode::NOT_FOUND, ErrorCode::InvalidInvite),
            AppError::TooManyStreams => {
                return too_many_requests(message, ErrorCode::RateLimited, STREAM_RETRY_SECS);
            }
            AppError::BannedFromGroup => coded(StatusCode::FORBIDDEN, ErrorCode::BannedFromGroup),
            AppError::GroupBanned { group_id } => (
                StatusCode::FORBIDDEN,
                ErrorBody {
                    group_id: Some(group_id),
                    ..ErrorBody::with_code(message, ErrorCode::GroupBanned)
                },
            ),
            AppError::MutedInGroup { group_id } => (
                StatusCode::FORBIDDEN,
                ErrorBody {
                    group_id: Some(group_id),
                    ..ErrorBody::with_code(message, ErrorCode::MutedInGroup)
                },
            ),
            AppError::OwnsGroup => coded(StatusCode::CONFLICT, ErrorCode::OwnsGroup),
            AppError::OwnNetwork => coded(StatusCode::BAD_REQUEST, ErrorCode::OwnNetwork),
            AppError::Forbidden(_) => (StatusCode::FORBIDDEN, ErrorBody::new(message)),
            AppError::NotFound(_) => (StatusCode::NOT_FOUND, ErrorBody::new(message)),
            AppError::FileTooLarge { max_bytes } => (
                StatusCode::PAYLOAD_TOO_LARGE,
                ErrorBody {
                    max_bytes: Some(max_bytes),
                    ..ErrorBody::with_code(message, ErrorCode::FileTooLarge)
                },
            ),
            AppError::UnsupportedFile => coded(
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                ErrorCode::UnsupportedFile,
            ),
            AppError::MediaBlocked => {
                coded(StatusCode::UNPROCESSABLE_ENTITY, ErrorCode::MediaBlocked)
            }
            AppError::AiProcessingNotAllowed => {
                coded(StatusCode::FORBIDDEN, ErrorCode::AiProcessingNotAllowed)
            }
            AppError::UploadUnavailable => {
                coded(StatusCode::CONFLICT, ErrorCode::UploadUnavailable)
            }
            AppError::RateLimited { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::RateLimited,
                    whole_seconds(retry_after),
                );
            }
            AppError::UploadQuotaExceeded { retry_after } => {
                return too_many_requests(
                    message,
                    ErrorCode::UploadQuotaExceeded,
                    whole_seconds(retry_after),
                );
            }
            AppError::DuplicateItem(item) => (
                StatusCode::CONFLICT,
                ErrorBody {
                    duplicate: Some(item),
                    ..ErrorBody::with_code(message, ErrorCode::DuplicateItem)
                },
            ),
            AppError::ExamConflict(exams) => {
                let mut exams = exams.into_iter();
                (
                    StatusCode::CONFLICT,
                    ErrorBody {
                        conflict: exams.next().map(Box::new),
                        other_conflicts: Some(exams.collect()),
                        ..ErrorBody::with_code(message, ErrorCode::ExamConflict)
                    },
                )
            }
            AppError::EditConflict(current) => (
                StatusCode::CONFLICT,
                ErrorBody {
                    current,
                    ..ErrorBody::with_code(message, ErrorCode::EditConflict)
                },
            ),
            AppError::NameTaken(_) => coded(StatusCode::CONFLICT, ErrorCode::NameTaken),
            AppError::Upstream { code, .. } => coded(StatusCode::BAD_GATEWAY, code),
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

/// The answer of the authorization server as it came, in the API's form.
fn forwarded_response(
    status: StatusCode,
    reply: crate::common::error_code::ErrorReply,
) -> Response {
    let body = ErrorBody {
        code: reply.code,
        retry_after: reply.retry_after,
        fields: reply.fields,
        ..ErrorBody::new(reply.error)
    };
    match reply.retry_after {
        Some(secs) => (
            status,
            [(header::RETRY_AFTER, secs.to_string())],
            Json(body),
        )
            .into_response(),
        None => (status, Json(body)).into_response(),
    }
}

/// Rounded up, so a client that waits exactly this long is never refused again.
fn whole_seconds(delta: chrono::TimeDelta) -> i64 {
    (delta.num_milliseconds().max(0) + 999) / 1000
}

pub type AppResult<T> = Result<T, AppError>;
