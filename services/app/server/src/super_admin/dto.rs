use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::common::{
    cloudinary::{Cloudinary, Delivery},
    email::{EmailActivity, EmailQuota},
    group_type::GroupType,
    metric::MetricPoint,
    pagination::{Limit, Offset, SortOrder},
    role::MemberRole,
};
use crate::error::ErrorCode;
use crate::identity::service_api::{AccountSignInDto, DatabaseStatsDto};
use crate::user::user_agent::{BrowserKind, ClientPlatform, DeviceKind};

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ChangeMembershipRoleDto {
    pub role: MemberRole,
}

#[derive(Debug, Clone, Copy, Default, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum UserStatusFilter {
    #[default]
    All,
    Active,
    Banned,
    Superadmin,
}

impl UserStatusFilter {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::All => "all",
            Self::Active => "active",
            Self::Banned => "banned",
            Self::Superadmin => "superadmin",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum UserSort {
    #[default]
    CreatedAt,
    LastActiveAt,
    Email,
}

impl UserSort {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::CreatedAt => "createdAt",
            Self::LastActiveAt => "lastActiveAt",
            Self::Email => "email",
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct UsersQuery {
    #[serde(default)]
    #[param(inline)]
    pub offset: Offset,
    #[serde(default)]
    #[param(inline)]
    pub limit: Limit,
    pub search: Option<String>,
    #[serde(default)]
    #[param(inline)]
    pub status: UserStatusFilter,
    #[serde(default)]
    #[param(inline)]
    pub sort: UserSort,
    #[serde(default)]
    #[param(inline)]
    pub order: SortOrder,
}

#[derive(Debug, Clone, Copy, Default, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum GroupTypeFilter {
    #[default]
    All,
    Regular,
    Abitur,
}

impl GroupTypeFilter {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::All => "all",
            Self::Regular => "regular",
            Self::Abitur => "abitur",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum GroupStatusFilter {
    #[default]
    All,
    Active,
    Banned,
}

impl GroupStatusFilter {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::All => "all",
            Self::Active => "active",
            Self::Banned => "banned",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum GroupSort {
    #[default]
    CreatedAt,
    Name,
    MemberCount,
    ItemCount,
}

impl GroupSort {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::CreatedAt => "createdAt",
            Self::Name => "name",
            Self::MemberCount => "memberCount",
            Self::ItemCount => "itemCount",
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct GroupsQuery {
    #[serde(default)]
    #[param(inline)]
    pub offset: Offset,
    #[serde(default)]
    #[param(inline)]
    pub limit: Limit,
    pub search: Option<String>,
    #[serde(default)]
    #[param(inline)]
    pub r#type: GroupTypeFilter,
    #[serde(default)]
    #[param(inline)]
    pub status: GroupStatusFilter,
    #[serde(default)]
    #[param(inline)]
    pub sort: GroupSort,
    #[serde(default)]
    #[param(inline)]
    pub order: SortOrder,
}

/// The superadmin page that shows more about something that needs attention.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AttentionArea {
    Access,
    Security,
    Server,
    Databases,
    Jobs,
    Emails,
    Reports,
}

/// What exactly needs attention. Each is there once at most.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "camelCase")]
#[sqlx(type_name = "text", rename_all = "camelCase")]
pub enum Concern {
    Shutdown,
    RegistrationPaused,
    Attack,
    StolenSessions,
    ServerLoad,
    Cpu,
    Memory,
    Disk,
    AppBackup,
    AppConnections,
    AppPool,
    AppCacheHits,
    AuthBackup,
    AuthConnections,
    AuthPool,
    AuthCacheHits,
    Jobs,
    EmailsMonth,
    EmailsDay,
    Reports,
    AccessUnread,
    SecurityUnread,
    ServerUnread,
    DatabasesUnread,
    JobsUnread,
    EmailsUnread,
    ReportsUnread,
}

/// Something a superadmin should look at, in words the alerts use as well.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AttentionItemDto {
    pub concern: Concern,
    pub area: AttentionArea,
    pub title: String,
    pub detail: Option<String>,
    /// Something is wrong, rather than work that waits.
    pub urgent: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StatsDto {
    pub user_count: i64,
    pub new_users_this_week: i64,
    pub group_count: i64,
    pub new_groups_this_week: i64,
    /// Open cases: the reported pieces of content, whoever reported them,
    /// automatic screening included.
    pub report_count: i64,
    /// When the longest waiting open report was filed.
    pub oldest_report_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivityDto {
    pub day: NaiveDate,
    pub new_users: i64,
    pub new_groups: i64,
    pub new_items: i64,
    pub app_opens: i64,
    pub active_users: i64,
    pub sign_ins: i64,
    pub failed_sign_ins: i64,
}

/// App opens of the last 28 days by what they came from, every kind listed
/// with zero where it had none.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ClientStatsDto {
    pub devices: Vec<DeviceOpens>,
    pub browsers: Vec<BrowserOpens>,
    pub platforms: Vec<PlatformOpens>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DeviceOpens {
    pub device: DeviceKind,
    pub opens: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct BrowserOpens {
    pub browser: BrowserKind,
    pub opens: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PlatformOpens {
    pub platform: ClientPlatform,
    pub opens: i64,
}

/// How every account, superadmins included, is secured and signs in. Each
/// breakdown splits all accounts into disjoint parts that add up to the total.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountSecurityDto {
    pub second_factor: SecondFactorBreakdown,
    pub google: GoogleBreakdown,
}

/// Authenticator app (TOTP) and passkeys, each on its own or both.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SecondFactorBreakdown {
    pub neither: i64,
    pub mfa_only: i64,
    pub passkey_only: i64,
    pub both: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GoogleBreakdown {
    pub not_linked: i64,
    /// Google linked next to a password.
    pub linked: i64,
    /// No password: the account signs in with Google or a passkey only.
    pub google_only: i64,
}

/// Every account, superadmins included, by when it last opened the app. The
/// parts are disjoint: an account counts only in the most recent window it
/// was active in, so they add up to the total.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActivityDto {
    pub last_day: i64,
    /// Active in the last 7 days, but not in the last 24 hours.
    pub last_week: i64,
    /// Active in the last 4 weeks, but not in the last 7 days.
    pub last_four_weeks: i64,
    /// Not active in the last 4 weeks, or never.
    pub inactive: i64,
}

pub const HOURS_PER_DAY: usize = 24;
pub const DAYS_PER_WEEK: usize = 7;

/// When in the week the app is used, in German local time. Each cell counts a
/// user at most once per day, so one person reloading the app all evening
/// does not outweigh a class opening it once.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyRhythmDto {
    /// Whole weeks the counts span, so every hour of the week is sampled equally often.
    pub weeks: i32,
    /// Rows run Monday to Sunday, columns from 0:00 to 23:00.
    pub active_users: [[i64; HOURS_PER_DAY]; DAYS_PER_WEEK],
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminUserDto {
    pub id: Uuid,
    pub email: String,
    pub username: String,
    pub is_superadmin: bool,
    /// Set while the account is banned.
    pub banned_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    /// The latest sign-in or use of the app.
    pub last_active_at: Option<DateTime<Utc>>,
    pub group_count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminUserDetailsDto {
    #[serde(flatten)]
    pub user: AdminUserDto,
    pub avatar_url: Option<String>,
    pub last_login_at: Option<DateTime<Utc>>,
    /// Pieces of the user's content with an upheld report.
    pub upheld_report_count: i64,
    /// Unset when the authorization server has no such account.
    pub sign_in: Option<AccountSignInDto>,
}

/// A member of a group as superadmins see them.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminMemberDto {
    pub user_id: Uuid,
    pub email: String,
    pub username: String,
    pub role: MemberRole,
    pub joined_at: DateTime<Utc>,
    /// Promoting a muted member lifts the mute.
    pub muted: bool,
    /// Set while the account is banned from the platform.
    pub banned_at: Option<DateTime<Utc>>,
    pub last_active_at: Option<DateTime<Utc>>,
    pub assignable_roles: Vec<MemberRole>,
}

/// A group as the admin queries select it, before its avatar's URL is signed.
#[derive(Debug)]
pub struct AdminGroupRow {
    pub id: Uuid,
    pub name: String,
    pub avatar_public_id: Option<String>,
    pub group_type: GroupType,
    pub owner_id: Uuid,
    pub owner_email: String,
    pub created_at: DateTime<Utc>,
    pub banned_at: Option<DateTime<Utc>>,
    pub member_count: i64,
    pub item_count: i64,
    pub note_count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminGroupDto {
    pub id: Uuid,
    pub name: String,
    pub avatar_url: Option<String>,
    pub group_type: GroupType,
    pub owner_id: Uuid,
    pub owner_email: String,
    pub created_at: DateTime<Utc>,
    /// Set while the group is banned.
    pub banned_at: Option<DateTime<Utc>>,
    pub member_count: i64,
    pub item_count: i64,
    pub note_count: i64,
}

impl AdminGroupDto {
    pub fn from_row(row: AdminGroupRow, cloudinary: &Cloudinary) -> Self {
        Self {
            avatar_url: row
                .avatar_public_id
                .map(|id| cloudinary.image_url(&id, Delivery::Image)),
            id: row.id,
            name: row.name,
            group_type: row.group_type,
            owner_id: row.owner_id,
            owner_email: row.owner_email,
            created_at: row.created_at,
            banned_at: row.banned_at,
            member_count: row.member_count,
            item_count: row.item_count,
            note_count: row.note_count,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UserMembershipDto {
    pub group_id: Uuid,
    pub group_name: String,
    pub role: MemberRole,
    pub joined_at: DateTime<Utc>,
    /// Promoting a muted member lifts the mute.
    pub muted: bool,
    pub assignable_roles: Vec<MemberRole>,
}

/// The emails Resend sent per day and how many of them failed to arrive, over
/// the same days as the daily activity.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EmailActivityDto {
    pub days: Vec<DailyEmailsDto>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DailyEmailsDto {
    pub day: NaiveDate,
    pub sent: u64,
    /// Bounced, or refused before delivery was tried.
    pub undelivered: u64,
}

impl From<EmailActivity> for EmailActivityDto {
    fn from(activity: EmailActivity) -> Self {
        Self {
            days: activity
                .days
                .into_iter()
                .map(|d| DailyEmailsDto {
                    day: d.day,
                    sent: d.sent,
                    undelivered: d.undelivered,
                })
                .collect(),
        }
    }
}

/// Emails used in the current billing month, and today, of the Resend plan.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EmailQuotaDto {
    pub used: u32,
    /// Absent on plans without a monthly limit.
    pub limit: Option<u32>,
    pub resets_at: String,
    /// Absent on plans without a daily limit.
    pub daily: Option<DailyEmailQuotaDto>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DailyEmailQuotaDto {
    pub used: u32,
    pub limit: u32,
}

impl From<EmailQuota> for EmailQuotaDto {
    fn from(quota: EmailQuota) -> Self {
        Self {
            used: quota.used,
            limit: quota.limit,
            resets_at: quota.resets_at,
            daily: quota.daily.map(|daily| DailyEmailQuotaDto {
                used: daily.used,
                limit: daily.limit,
            }),
        }
    }
}

/// A scheduled background job (a pg_cron cleanup, the asset sweep or the backup) with the
/// rows it should already have removed. Anything above zero means it is not running.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundJobDto {
    /// The name it is scheduled under.
    pub job: String,
    pub label: String,
    /// What it does, and when what it handles is due.
    pub rule: Option<String>,
    pub overdue_count: i64,
}

/// The time windows, ending now, that the server metrics can be shown for. A fixed set keeps
/// every request to Hetzner and every read of the memory samples small and predictable.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
pub enum MetricsRange {
    #[serde(rename = "1h")]
    Hour,
    #[serde(rename = "24h")]
    Day,
    #[serde(rename = "7d")]
    Week,
    #[serde(rename = "28d")]
    FourWeeks,
}

impl MetricsRange {
    /// Samples per series whatever the window, enough for a smooth line at
    /// chart width without sending more points than there are pixels.
    pub const SAMPLES: u32 = 240;

    pub const fn span(self) -> Duration {
        const HOUR: u64 = 60 * 60;
        Duration::from_secs(match self {
            Self::Hour => HOUR,
            Self::Day => 24 * HOUR,
            Self::Week => 7 * 24 * HOUR,
            Self::FourWeeks => 28 * 24 * HOUR,
        })
    }

    pub fn step(self) -> Duration {
        self.span() / Self::SAMPLES
    }

    /// The step in whole seconds, which every window's step is.
    pub fn step_secs(self) -> i64 {
        i64::try_from(self.step().as_secs()).unwrap_or_default()
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ServerMetricsQuery {
    #[param(inline)]
    pub range: MetricsRange,
}

/// The window is sent along so charts span all of it, even where the series
/// start late or have gaps.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ServerMetricsDto {
    pub start: i64,
    pub end: i64,
    /// What Hetzner measures; unset when it cannot be asked.
    pub load: Option<ServerLoadDto>,
    /// Why `load` is unset.
    pub load_error: Option<ErrorCode>,
    /// Bytes in use, the mean of the samples in each step; a gap where no sample fell.
    pub memory: Vec<MetricPoint>,
    /// The memory the server has, in bytes; `null` until the first sample was taken.
    pub memory_total_bytes: Option<i64>,
    /// As of now; unset where it cannot be read.
    pub disk: Option<DiskUsageDto>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ServerLoadDto {
    pub cores: u32,
    /// Percent of all cores, 0 to 100.
    pub cpu: Vec<MetricPoint>,
    /// Bytes per second, like `network_out`.
    pub network_in: Vec<MetricPoint>,
    pub network_out: Vec<MetricPoint>,
}

/// The file system the server runs on.
#[derive(Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DiskUsageDto {
    pub used_bytes: i64,
    /// Without what is reserved for the system, so `used_bytes` of it is the
    /// share `df` shows.
    pub total_bytes: i64,
}

/// How far back the security page looks for failed sign-ins.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
pub enum AnomalyRange {
    #[serde(rename = "24h")]
    Day,
    #[serde(rename = "7d")]
    Week,
}

impl AnomalyRange {
    pub const fn hours(self) -> i32 {
        match self {
            Self::Day => 24,
            Self::Week => 7 * 24,
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AnomaliesQuery {
    #[param(inline)]
    pub range: AnomalyRange,
}

/// How long a network stays blocked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum BlockDuration {
    Hour,
    Day,
    Week,
    Month,
    /// Until a superadmin lifts it.
    Permanent,
}

impl BlockDuration {
    pub fn length(self) -> Option<chrono::TimeDelta> {
        match self {
            Self::Hour => Some(chrono::TimeDelta::hours(1)),
            Self::Day => Some(chrono::TimeDelta::days(1)),
            Self::Week => Some(chrono::TimeDelta::weeks(1)),
            Self::Month => Some(chrono::TimeDelta::days(30)),
            Self::Permanent => None,
        }
    }
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct BlockNetworkDto {
    /// An address or a network in CIDR notation, such as `203.0.113.0/24`.
    pub network: String,
    pub duration: BlockDuration,
}

/// The API's database and the authorization server's.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DatabasesDto {
    pub app: DatabaseStatsDto,
    pub auth: DatabaseStatsDto,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_range_yields_the_same_number_of_whole_second_steps() {
        for range in [
            MetricsRange::Hour,
            MetricsRange::Day,
            MetricsRange::Week,
            MetricsRange::FourWeeks,
        ] {
            let step = range.step();
            assert_eq!(step.subsec_nanos(), 0, "{range:?}");
            assert_eq!(range.span().as_secs() / step.as_secs(), 240, "{range:?}");
        }
    }

    #[test]
    fn parses_ranges_from_their_short_names() {
        let parse = |raw: &str| serde_json::from_str::<MetricsRange>(&format!("\"{raw}\"")).ok();

        assert_eq!(parse("1h"), Some(MetricsRange::Hour));
        assert_eq!(parse("28d"), Some(MetricsRange::FourWeeks));
        assert_eq!(parse("30d"), None);
        assert_eq!(parse("90d"), None);
    }
}
