//! The account settings the app shows and the API passes on to the
//! authorization server: sign-in methods, two-factor authentication,
//! passkeys, Google and Apple, sessions, and the account actions that take
//! whatever the user enters (a password, a code, a passkey, Google, Apple) to
//! the authorization server's own pages. They are copies of the authorization
//! server's types, held to its description by the contract test in `identity::service_api`.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SignInMethods {
    pub password: bool,
    pub passkeys: usize,
    pub google: bool,
    pub apple: bool,
    /// Not a way to sign in, but what each of them asks for in addition.
    pub two_factor: bool,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    pub family_id: Uuid,
    pub issued_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    pub user_agent: Option<String>,
    pub ip_address: Option<String>,
    pub location: Option<IpLocation>,
    /// Unset for a session on the web.
    pub app: Option<SessionApp>,
}

/// The native app a session runs in, as the app names itself.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionApp {
    pub platform: AppPlatform,
    /// As of the session's last refresh; unset for app versions that do not
    /// name theirs yet.
    pub version: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum AppPlatform {
    Ios,
    Android,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IpLocation {
    pub city: Option<String>,
    pub country: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionListDto {
    pub sessions: Vec<SessionInfo>,
    /// The session the request was made in.
    pub current_family_id: Uuid,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MfaStatusDto {
    pub mfa_enabled: bool,
    /// Only while two-factor authentication is on.
    pub recovery_codes_left: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RenamePasskeyDto {
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeySummary {
    pub id: Uuid,
    pub name: String,
    pub created_at: DateTime<Utc>,
    pub last_used_at: Option<DateTime<Utc>>,
    /// Base64url, as the browser reports it, so the client can tell the
    /// passkey manager which credentials still exist.
    pub credential_id: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyList {
    pub passkeys: Vec<PasskeySummary>,
    pub rp_id: String,
    /// The user handle the passkeys carry, base64url-encoded.
    pub user_handle: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LinkedProviderDto {
    pub provider: String,
    /// The address the provider account belongs to.
    pub email: String,
}

/// What the app hands over to the authorization server. Each is a page there
/// that takes whatever the user enters for it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum AccountAction {
    /// Confirms who the user is, for an action the app then repeats.
    Confirm,
    /// Changes the password, or sets a first one.
    Password,
    /// Changes the account's email address.
    Email,
    /// Turns on two-factor authentication.
    TwoFactor,
    /// Replaces the recovery codes.
    RecoveryCodes,
    /// Adds a passkey.
    Passkey,
    /// Links a Google account.
    Google,
    /// Links an Apple Account.
    Apple,
}

/// The API asks for an account action on the user's behalf.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StartAccountActionDto {
    pub action: AccountAction,
    /// Where the outcome goes: an address on the app's origin, which gets it
    /// in its query. The page of the web app the user left from, or the link
    /// a native app is opened with.
    pub return_url: String,
}

/// The page that takes the action; it works once, for a few minutes.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActionLinkDto {
    pub url: String,
}

/// An AI assistant connected to the account.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedAgentDto {
    pub client_id: String,
    pub name: String,
    /// Where its connection goes, as the consent page showed it.
    pub redirect_host: String,
    /// It may change things, not only read them.
    pub may_write: bool,
    pub connected_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    /// The session it acts in, the `sid` of its tokens.
    pub session_id: Uuid,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedAgentListDto {
    pub agents: Vec<ConnectedAgentDto>,
}
