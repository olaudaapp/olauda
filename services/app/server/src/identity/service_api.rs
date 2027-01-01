//! How the API calls the authorization server's service API (`/internal`),
//! and what the calls that concern the API alone exchange. The account
//! settings it passes on for the app are in [`super::account_settings`].
//!
//! Every call carries a service token (`Authorization: Bearer`, scope
//! [`ACCOUNTS_SCOPE`](crate::common::tokens::ACCOUNTS_SCOPE)). A call made
//! for a user names them and their session in the headers below, and passes on the
//! user's address and browser in `X-Forwarded-For` and `User-Agent`, so the
//! authorization server logs and limits the user, not the API.

use super::account_settings::ConnectedAgentDto;
use crate::common::{locale::Locale, theme::Theme};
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

/// How an account signs in, for superadmins helping its owner.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountSignInDto {
    pub has_password: bool,
    /// The linked providers, such as `google` or `apple`.
    pub providers: Vec<String>,
    pub passkey_count: i64,
    pub mfa_enabled: bool,
    /// Recovery codes not used yet.
    pub recovery_codes_left: i64,
    /// Until when password, second factor or reauthentication are locked,
    /// the latest of the locks that hold now.
    pub locked_until: Option<DateTime<Utc>>,
    /// Connected AI assistants.
    pub assistant_count: i64,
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
/// authorization server so its auth client can tell.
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
    pub email_changes: Vec<EmailChange>,
    /// The AI assistants connected to the account.
    pub connected_agents: Vec<ConnectedAgentDto>,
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
    /// The native app it ran in, `ios` or `android`; unset on the web.
    pub app_platform: Option<String>,
    pub app_versions: Vec<String>,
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

/// A code mailed to the new address of an email change.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EmailChange {
    pub new_email: String,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub used: bool,
    pub attempts: i32,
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
    /// An address or a network in CIDR notation.
    #[schema(value_type = Option<String>)]
    pub ip: Option<ipnetwork::IpNetwork>,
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

/// What needs the superadmins' attention, for an email to each of them.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AlertEmailDto {
    /// The superadmins' accounts.
    pub recipients: Vec<Uuid>,
    /// One English sentence per problem, at least one.
    pub lines: Vec<String>,
}

/// A network superadmins blocked from signing in and up.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NetworkBlockDto {
    pub id: Uuid,
    /// In CIDR notation, such as `203.0.113.0/24`.
    pub network: String,
    pub created_at: DateTime<Utc>,
    /// Unset for a block that holds until it is lifted.
    pub expires_at: Option<DateTime<Utc>>,
    /// The superadmin who blocked it, while the account exists.
    pub created_by_email: Option<String>,
}

/// Blocks a network, or renews the block that holds for it.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NewNetworkBlockDto {
    /// An address or a network in CIDR notation.
    pub network: String,
    /// Unset to block until the block is lifted.
    pub expires_at: Option<DateTime<Utc>>,
    /// The superadmin who blocks it.
    pub created_by: Uuid,
}

/// Failed sign-ins over a recent window: how many there were, the networks
/// they came from and the accounts they were aimed at.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecurityAnomaliesDto {
    pub since: DateTime<Utc>,
    /// Wrong passwords and attempts for addresses no account has.
    pub failed_sign_ins: i64,
    pub failed_second_factors: i64,
    /// Locks of password sign-in, second factors and reauthentication.
    pub lockouts: i64,
    /// Sessions ended because a spent refresh token came back.
    pub stolen_sessions: i64,
    /// The networks that stand out, most failures first.
    pub networks: Vec<SuspiciousNetworkDto>,
    /// The accounts that stand out, most failures first.
    pub accounts: Vec<TargetedAccountDto>,
}

/// A network failed sign-ins came from: an IPv4 address or an IPv6 /64, as
/// rate limits count clients.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SuspiciousNetworkDto {
    /// In CIDR notation, such as `203.0.113.7/32`.
    pub network: String,
    pub failures: i64,
    /// The distinct known accounts it failed at.
    pub accounts: i64,
    /// Sign-ins that succeeded from it, such as from a school's shared
    /// address.
    pub successes: i64,
    /// Where the GeoIP service places it, when it knows.
    pub country: Option<String>,
    /// A block holds for it now.
    pub blocked: bool,
    /// The latest failed attempt from it.
    pub last_attempt_at: DateTime<Utc>,
}

/// An account failed sign-ins were aimed at.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TargetedAccountDto {
    pub user_id: Uuid,
    /// While the account exists.
    pub email: Option<String>,
    pub failures: i64,
    pub lockouts: i64,
    /// The latest failed attempt at it.
    pub last_attempt_at: DateTime<Utc>,
}

/// A database's size, load and backups, for the superadmins' database page.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseStatsDto {
    pub size_bytes: i64,
    /// How much the tables grew over the last seven days, by their daily
    /// record; unset until a week is recorded.
    pub growth_bytes: Option<i64>,
    /// Client connections to the database server, of every database on it.
    pub connections: i64,
    pub max_connections: i64,
    /// The service's own connections to the database.
    pub pool: ConnectionPoolDto,
    /// The share of reads served from memory since the statistics were reset.
    pub cache_hit_ratio: Option<f64>,
    /// The largest tables, largest first.
    pub tables: Vec<TableStatsDto>,
    /// The queries the most time went into, most first; unset while
    /// `pg_stat_statements` is not loaded.
    pub slow_queries: Option<Vec<SlowQueryDto>>,
    /// Unset until the first backup is recorded.
    pub latest_backup: Option<DatabaseBackupDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionPoolDto {
    /// Open connections, idle ones included.
    pub size: u32,
    pub idle: u32,
    pub max: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TableStatsDto {
    pub name: String,
    /// The table with its indexes and TOAST data.
    pub total_bytes: i64,
    /// Estimates, as of the last vacuum or analyze.
    pub live_rows: i64,
    pub dead_rows: i64,
    /// Over the last seven days; unset until a week is recorded.
    pub growth_bytes: Option<i64>,
}

/// A query as `pg_stat_statements` records it: its values replaced by
/// placeholders, so it holds no user data.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SlowQueryDto {
    pub query: String,
    pub calls: i64,
    pub mean_ms: f64,
    pub total_ms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseBackupDto {
    /// The encrypted dump's size.
    pub size_bytes: i64,
    pub completed_at: DateTime<Utc>,
}

/// The API keeps its own copies of the authorization server's types; these
/// tests hold them to the description the authorization server publishes,
/// so neither side can change a field the other one still reads.
#[cfg(test)]
mod contract {
    use super::*;
    use crate::{
        common::{error_code::ErrorCode, locale::Locale, theme::Theme},
        identity::account_settings::*,
    };
    use serde_json::Value;
    use utoipa::ToSchema;

    const AUTH_SERVER_OPENAPI: &str = include_str!("../../../../auth/server/openapi.json");

    fn schema_of<T: ToSchema>() -> (String, Value) {
        let name = T::name().into_owned();
        let schema = serde_json::to_value(T::schema()).unwrap();
        (name, schema)
    }

    #[test]
    fn the_copies_match_the_authorization_servers_types() {
        let published: Value = serde_json::from_str(AUTH_SERVER_OPENAPI).unwrap();
        let components = &published["components"]["schemas"];

        let copies = [
            schema_of::<AccountProfileDto>(),
            schema_of::<SignUpPreferences>(),
            schema_of::<AccountLanguageDto>(),
            schema_of::<AccountSignInDto>(),
            schema_of::<AccountSecurityStatsDto>(),
            schema_of::<SignInDayDto>(),
            schema_of::<AccessControlsDto>(),
            schema_of::<CredentialsExport>(),
            schema_of::<LinkedAccount>(),
            schema_of::<PasskeyRecord>(),
            schema_of::<RecoveryCodeRecord>(),
            schema_of::<Session>(),
            schema_of::<SecurityEventEntry>(),
            schema_of::<PasswordReset>(),
            schema_of::<EmailVerification>(),
            schema_of::<EmailChange>(),
            schema_of::<EventPosition>(),
            schema_of::<SecurityEventSearchDto>(),
            schema_of::<SecurityEventRecord>(),
            schema_of::<SecurityEventPageDto>(),
            schema_of::<JobBacklogDto>(),
            schema_of::<AlertEmailDto>(),
            schema_of::<NetworkBlockDto>(),
            schema_of::<NewNetworkBlockDto>(),
            schema_of::<SecurityAnomaliesDto>(),
            schema_of::<SuspiciousNetworkDto>(),
            schema_of::<TargetedAccountDto>(),
            schema_of::<DatabaseStatsDto>(),
            schema_of::<ConnectionPoolDto>(),
            schema_of::<TableStatsDto>(),
            schema_of::<SlowQueryDto>(),
            schema_of::<DatabaseBackupDto>(),
            schema_of::<SignInMethods>(),
            schema_of::<SessionInfo>(),
            schema_of::<SessionApp>(),
            schema_of::<AppPlatform>(),
            schema_of::<IpLocation>(),
            schema_of::<SessionListDto>(),
            schema_of::<MfaStatusDto>(),
            schema_of::<RenamePasskeyDto>(),
            schema_of::<PasskeySummary>(),
            schema_of::<PasskeyList>(),
            schema_of::<LinkedProviderDto>(),
            schema_of::<AccountAction>(),
            schema_of::<StartAccountActionDto>(),
            schema_of::<AccountActionLinkDto>(),
            schema_of::<ConnectedAgentDto>(),
            schema_of::<ConnectedAgentListDto>(),
            schema_of::<ErrorCode>(),
            schema_of::<Locale>(),
            schema_of::<Theme>(),
        ];

        let drifted: Vec<&str> = copies
            .iter()
            .filter(|(name, schema)| &components[name.as_str()] != schema)
            .map(|(name, _)| name.as_str())
            .collect();
        assert!(
            drifted.is_empty(),
            "differ from services/auth/server/openapi.json: {drifted:?}"
        );
    }
}
