//! The reasons a client tells failures apart by. The authorization server
//! keeps the same list, so a failure the API passes on from it keeps its
//! code; `identity::service_api`'s contract test holds the two together.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Every reason a client may tell apart and act on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    /// The access token is missing or expired; a refresh can fix it.
    AuthRequired,
    MfaChallengeExpired,
    LoginLocked,
    MfaLocked,
    EmailCodeThrottled,
    PasskeyChallengeExpired,
    PasskeyUnknown,
    PasskeyRejected,
    PasskeyRegistrationRejected,
    PasskeyAlreadyRegistered,
    PasskeyLimitReached,
    InvalidCredentials,
    /// A superadmin banned the account, so it can't sign in.
    AccountSuspended,
    IncorrectPassword,
    EmailAlreadyRegistered,
    /// The new address of an email change is the current one.
    EmailUnchanged,
    EmailNotVerified,
    SecondFactorRequired,
    InvalidSecondFactor,
    EmailCodeExhausted,
    LastSignInMethod,
    /// The user owns a group, which has to go to someone else or be deleted
    /// before their account can be.
    OwnsGroup,
    ReauthRequired,
    ReauthLocked,
    /// The page of an account action expired; it has to be started again in
    /// the app.
    AccountActionExpired,
    RegistrationPaused,
    Shutdown,
    InvalidInvite,
    BannedFromGroup,
    GroupBanned,
    MutedInGroup,
    FileTooLarge,
    UnsupportedFile,
    MediaBlocked,
    UploadUnavailable,
    UploadQuotaExceeded,
    DuplicateItem,
    ExamConflict,
    /// Someone else changed it since the client loaded it; the client asks
    /// before it replaces their changes.
    EditConflict,
    NameTaken,
    RateLimited,
    ResendNotConfigured,
    ResendKeyRejected,
    ResendUnreachable,
    HetznerTokenRejected,
    HetznerServerNotFound,
    HetznerUnreachable,
    HolidaysUnreachable,
    GeminiNotConfigured,
    GeminiUnreachable,
    /// The native app is older than the oldest version the API supports;
    /// it has to be updated from the store.
    ClientOutdated,
    /// A superadmin blocked the network the request comes from, so nobody
    /// can sign in or up from there.
    NetworkBlocked,
    /// A superadmin tried to block the network their own request comes
    /// from, which would lock them out.
    OwnNetwork,
    /// The request would hand content to Google Gemini, which the member has
    /// not allowed; the client asks for permission and repeats it.
    AiProcessingNotAllowed,
}

/// An error response as both services send it, read back by the API when it
/// passes on a failure of the authorization server.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorReply {
    pub error: String,
    #[serde(default)]
    pub code: Option<ErrorCode>,
    #[serde(default)]
    pub retry_after: Option<i64>,
    #[serde(default)]
    pub fields: Option<Vec<String>>,
}
