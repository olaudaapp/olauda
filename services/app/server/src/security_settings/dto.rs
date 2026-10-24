//! The account settings the app shows and the API passes on to the
//! authorization server: sign-in methods, two-factor authentication,
//! passkeys, Google and Apple, sessions, and the account actions that take
//! whatever the user enters (a password, a code, a passkey, Google or Apple)
//! to the authorization server's own pages. They are copies of the authorization server's types,
//! held to its description by the contract test in `identity::service_api`.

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

/// Where the outcome of an account action goes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", tag = "to")]
pub enum AccountActionReturn {
    /// The app window that opened the page, which gets the outcome as a
    /// message; the page then closes.
    Opener,
    /// An address on the app's origin, which gets the outcome in its query:
    /// a page of the web app, or the link a native app is opened with.
    Link { url: String },
}

/// The API asks for an account action on the user's behalf.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StartAccountActionDto {
    pub action: AccountAction,
    pub return_to: AccountActionReturn,
}

/// The page that takes the action; it works once, for a few minutes.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActionLinkDto {
    pub url: String,
}
