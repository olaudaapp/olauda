//! How the API calls the authorization server's service API (`/internal`),
//! and what the calls that concern the API alone exchange. The account
//! settings it passes on for the app are in [`crate::account`].
//!
//! Every call carries a service token (`Authorization: Bearer`, scope
//! [`ACCOUNTS_SCOPE`](crate::tokens::ACCOUNTS_SCOPE)). A call made for a user
//! names them and their session in the headers below, and passes on the
//! user's address and browser in `X-Forwarded-For` and `User-Agent`, so the
//! authorization server logs and limits the user, not the API.

use crate::{locale::Locale, theme::Theme};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::ToSchema;
use uuid::Uuid;

/// The user the call acts for, as the access token's `sub` named them.
pub const USER_HEADER: &str = "x-olauda-user";
/// The session the user made the request in, the access token's `sid`.
pub const SESSION_HEADER: &str = "x-olauda-session";

/// What the API copies when it first sees an account.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountProfileDto {
    pub email: String,
    pub created_at: DateTime<Utc>,
    /// Chosen at sign-up; the API keeps them from then on.
    pub sign_up_preferences: SignUpPreferences,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SignUpPreferences {
    #[serde(default)]
    pub theme: Option<Theme>,
    #[serde(default)]
    pub language: Option<Locale>,
}

/// The language the account's emails are written in.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountLanguageDto {
    pub language: Locale,
}

/// The accounts a page of the superadmin's user list shows.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountIdsDto {
    pub ids: Vec<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountSummaryDto {
    pub id: Uuid,
    pub mfa_enabled: bool,
}

/// How the accounts are secured, counted over all of them.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountSecurityStatsDto {
    pub neither: i64,
    pub mfa_only: i64,
    pub passkey_only: i64,
    pub both: i64,
    pub google_not_linked: i64,
    pub google_linked: i64,
    pub google_only: i64,
}

/// Sign-ins on one day, for the superadmin's daily activity.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SignInDayDto {
    pub day: NaiveDate,
    pub succeeded: i64,
    pub failed: i64,
}

/// The platform switches superadmins set in the API, mirrored to the
/// authorization server so its login UI can tell.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccessControlsDto {
    pub registration_paused: bool,
    pub shutdown: bool,
}

/// What the authorization server holds about a user, for their data export.
/// Field names are part of the export format.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CredentialsExport {
    pub has_password: bool,
    pub mfa_enabled: bool,
    pub mfa_failed_attempts: i32,
    pub mfa_locked_until: Option<DateTime<Utc>>,
    pub password_failed_attempts: i32,
    pub password_locked_until: Option<DateTime<Utc>>,
    pub reauth_failed_attempts: i32,
    pub reauth_locked_until: Option<DateTime<Utc>>,
    pub last_login_at: Option<DateTime<Utc>>,
    pub linked_accounts: Vec<LinkedAccount>,
    pub passkeys: Vec<PasskeyRecord>,
    pub recovery_codes: Vec<RecoveryCodeRecord>,
    pub sessions: Vec<Session>,
    pub events: Vec<SecurityEventEntry>,
    pub password_resets: Vec<PasswordReset>,
    pub email_verifications: Vec<EmailVerification>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LinkedAccount {
    pub provider: String,
    pub provider_user_id: String,
    pub provider_email: String,
    pub linked_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyRecord {
    pub name: String,
    /// Hex-encoded, the same identifier the authenticator holds.
    pub credential_id: String,
    pub created_at: DateTime<Utc>,
    pub last_used_at: Option<DateTime<Utc>>,
}

/// Only when a code was created and used: the codes themselves are stored as
/// keyed hashes that identify nothing on their own.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryCodeRecord {
    pub created_at: DateTime<Utc>,
    pub used_at: Option<DateTime<Utc>>,
}

/// One session, summarised over all of its rotated refresh tokens.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: Uuid,
    pub started_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub revoked_reason: Option<String>,
    pub ip_addresses: Vec<String>,
    pub user_agents: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEventEntry {
    pub event_type: String,
    pub outcome: String,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub group_id: Option<Uuid>,
    #[schema(value_type = Object)]
    pub metadata: Value,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasswordReset {
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub used: bool,
    pub attempts: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EmailVerification {
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

/// An account the API held before sign-in moved to the authorization server,
/// copied once (see the API's `migrate-accounts` command).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedAccount {
    pub id: Uuid,
    pub email: String,
    pub password_hash: Option<String>,
    /// The authenticator secret in base32, decrypted by the API and
    /// encrypted again with the authorization server's own key.
    pub totp_secret: Option<String>,
    pub mfa_last_used_step: Option<i64>,
    pub language: Locale,
    pub suspended: bool,
    pub last_login_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub google: Option<ImportedGoogleLink>,
    pub recovery_codes: Vec<ImportedRecoveryCode>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedGoogleLink {
    pub provider_user_id: String,
    pub provider_email: String,
    pub linked_at: DateTime<Utc>,
}

/// Stays usable as long as the authorization server keys recovery codes with
/// the secret the API hashed them with.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedRecoveryCode {
    /// The keyed hash, hex-encoded.
    pub code_hash: String,
    pub created_at: DateTime<Utc>,
    pub used_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedAccountsDto {
    pub accounts: Vec<ImportedAccount>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportResultDto {
    /// Accounts created now; ones imported before are left as they are.
    pub imported: usize,
}

/// Where a page of the security log starts: after the entry at this position
/// in the order asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EventPosition {
    pub created_at: DateTime<Utc>,
    pub id: Uuid,
}

/// The superadmins' filters of their event log, as the authorization server
/// applies them to its own security events. Filters it has no data for
/// (groups, the activity log) are the API's to leave it out for.
#[derive(Debug, Clone, Default, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEventSearchDto {
    pub user_id: Option<Uuid>,
    pub category: Option<String>,
    pub event_type: Option<String>,
    /// `success` or `failure`.
    pub outcome: Option<String>,
    #[schema(value_type = Option<String>)]
    pub ip: Option<std::net::IpAddr>,
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
    pub search: Option<String>,
    pub newest_first: bool,
    pub after: Option<EventPosition>,
    pub limit: i64,
    /// Whether to count every matching entry, as for a first page.
    pub with_total: bool,
}

/// A security event of the authorization server, with the email addresses of
/// the accounts it refers to as far as they still exist.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEventRecord {
    pub id: Uuid,
    pub event_type: String,
    pub outcome: String,
    pub user_id: Option<Uuid>,
    pub user_email: Option<String>,
    pub actor_id: Option<Uuid>,
    pub actor_email: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    #[schema(value_type = Object)]
    pub metadata: Value,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEventPageDto {
    pub items: Vec<SecurityEventRecord>,
    pub total: Option<i64>,
}

/// How far a scheduled job of the authorization server is behind: the rows
/// it should have removed already, or one for a missed backup.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JobBacklogDto {
    pub job: String,
    pub overdue_count: i64,
}
