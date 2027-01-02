//! The shape of `data.json`. Field names are part of the export format, so
//! renaming one is a breaking change for anyone importing the file.

use crate::common::cloudinary::ResourceType;
pub use crate::identity::account_settings::ConnectedAgentDto;
pub use crate::identity::service_api::{
    EmailChange, EmailVerification, LinkedAccount, PasskeyRecord, PasswordReset,
    RecoveryCodeRecord, SecurityEventEntry, Session,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Serialize;
use serde_json::Value;
use uuid::Uuid;

/// The ZIP the export downloads as.
#[derive(utoipa::ToSchema)]
#[schema(value_type = String, format = Binary)]
#[expect(
    dead_code,
    reason = "describes the download in the API documentation only"
)]
pub struct DataArchive(Vec<u8>);

pub const FORMAT: &str = "olauda/data-export";
pub const FORMAT_VERSION: u32 = 5;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataExport {
    pub format: &'static str,
    pub version: u32,
    pub exported_at: DateTime<Utc>,
    pub account: AccountExport,
    pub linked_accounts: Vec<LinkedAccount>,
    pub groups: GroupsExport,
    pub content: ContentExport,
    pub interactions: InteractionsExport,
    pub reports: ReportsExport,
    pub security: SecurityExport,
    pub activity_log: Vec<ActivityEntry>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountExport {
    #[serde(flatten)]
    pub account: Account,
    /// The name other group members see instead of the email.
    pub display_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: Uuid,
    pub email: String,
    pub has_password: bool,
    pub mfa_enabled: bool,
    pub mfa_failed_attempts: i32,
    pub mfa_locked_until: Option<DateTime<Utc>>,
    pub password_failed_attempts: i32,
    pub password_locked_until: Option<DateTime<Utc>>,
    pub reauth_failed_attempts: i32,
    pub reauth_locked_until: Option<DateTime<Utc>>,
    pub preferences: Value,
    pub platform_role: Option<String>,
    pub last_active_group_id: Option<Uuid>,
    pub last_login_at: Option<DateTime<Utc>>,
    /// When the user last reset what suggestions learned about them.
    pub suggestions_reset_at: Option<DateTime<Utc>>,
    pub banned_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupsExport {
    pub memberships: Vec<Membership>,
    pub courses: Vec<CourseChoice>,
    pub past_courses: Vec<PastCourseChoice>,
    pub bans: Vec<GroupBan>,
    pub mutes: Vec<GroupMute>,
    pub invites: Vec<GroupInvite>,
    pub shared_links: Vec<SharedLink>,
    pub join_requests: Vec<JoinRequest>,
    pub calendar_subscriptions: Vec<CalendarSubscription>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Membership {
    pub group_id: Uuid,
    pub group_name: String,
    pub role: String,
    pub is_owner: bool,
    pub done_course_setup: bool,
    pub personalized: bool,
    /// Whether the group may send the user notifications.
    pub notifications: bool,
    pub joined_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CourseChoice {
    pub group_id: Uuid,
    pub subject: String,
    pub course: String,
    pub course_type: Option<String>,
    pub enrolled_at: DateTime<Utc>,
}

/// A course the person took until a day, before they took others. Its name is
/// gone once the group deleted it.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PastCourseChoice {
    pub group_id: Uuid,
    pub subject: Option<String>,
    pub course: Option<String>,
    pub taken_until: NaiveDate,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupBan {
    pub group_id: Uuid,
    pub group_name: String,
    pub banned_at: DateTime<Utc>,
}

/// Who muted the user is another member's data and stays out.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupMute {
    pub group_id: Uuid,
    pub group_name: String,
    pub muted_at: DateTime<Utc>,
}

/// Invites the user created, used or revoked. Who else used an invite is
/// another member's data and stays out; the token is a bearer credential. An
/// invite for several people records only how many joined with it, so using
/// one shows up in the security events alone.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupInvite {
    pub group_id: Uuid,
    pub group_name: String,
    pub created_by_you: bool,
    pub used_by_you: bool,
    pub revoked_by_you: bool,
    pub max_uses: i32,
    pub use_count: i32,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub used_at: Option<DateTime<Utc>>,
    pub revoked_at: Option<DateTime<Utc>>,
}

/// A link with which the user showed a task or note to people outside its
/// group. The link itself is kept only as a digest.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedLink {
    pub group_id: Uuid,
    pub group_name: String,
    pub task_id: Option<Uuid>,
    pub note_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

/// The user asked to join while signed in. Who allowed it is another member's
/// data and stays out.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JoinRequest {
    pub group_id: Uuid,
    pub group_name: String,
    pub allowed: bool,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

/// The link itself opens the schedule without signing in, so it stays out
/// like every other access secret.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarSubscription {
    pub group_id: Uuid,
    pub group_name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentExport {
    pub tasks: Vec<Task>,
    pub notes: Vec<Note>,
    pub files: Vec<UploadedFile>,
    pub announcements: Vec<Announcement>,
    pub system_announcements: Vec<SystemAnnouncement>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: Uuid,
    pub group_id: Uuid,
    pub group_name: String,
    pub category: String,
    pub r#type: Option<String>,
    pub title: String,
    pub subject: String,
    pub course: Option<String>,
    pub description: Option<String>,
    pub editor_note: Option<String>,
    pub due_date: DateTime<Utc>,
    /// Nobody else in the group sees it.
    pub private: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: Uuid,
    pub group_id: Uuid,
    pub group_name: String,
    pub title: String,
    pub subject: String,
    pub course: Option<String>,
    pub content: String,
    pub lesson_date: Option<NaiveDate>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadedFile {
    pub name: Option<String>,
    pub format: String,
    pub resource_type: ResourceType,
    pub purpose: String,
    pub task_id: Option<Uuid>,
    pub note_id: Option<Uuid>,
    pub uploaded_at: DateTime<Utc>,
    pub url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Announcement {
    pub id: Uuid,
    pub group_id: Uuid,
    pub group_name: String,
    pub content: String,
    pub important: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// An announcement to every user, posted as a superadmin.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemAnnouncement {
    pub id: Uuid,
    pub content: String,
    pub important: bool,
    pub starts_at: DateTime<Utc>,
    pub ends_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InteractionsExport {
    pub task_states: Vec<TaskState>,
    pub edited_tasks: Vec<TaskEdit>,
    pub read_announcements: Vec<AnnouncementRead>,
    pub read_system_announcements: Vec<AnnouncementRead>,
    pub homework_answers: Vec<HomeworkAnswerEntry>,
    pub recap_days: Vec<RecapDay>,
}

/// A task the user checked off, pinned, archived or kept.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskState {
    pub task_id: Uuid,
    pub state: String,
    pub at: DateTime<Utc>,
}

/// When the user last edited a task, their own or another member's.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskEdit {
    pub task_id: Uuid,
    pub edited_at: DateTime<Utc>,
}

/// What the user answered when asked whether a lesson gave homework:
/// `yes`, `no`, or `dismissed` for a question hidden without an answer.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HomeworkAnswerEntry {
    pub group_id: Uuid,
    pub lesson_date: NaiveDate,
    /// A built-in subject's key, such as `math`, or the name the group gave it.
    pub subject: String,
    pub course: Option<String>,
    pub answer: String,
    pub answered_at: DateTime<Utc>,
}

/// A day the user caught up on with the recap, so they are not asked about
/// its homework.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecapDay {
    pub group_id: Uuid,
    pub day: NaiveDate,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementRead {
    pub announcement_id: Uuid,
    pub read_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportsExport {
    pub filed: Vec<FiledReport>,
    pub about_your_content: Vec<ReportAboutYou>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FiledReport {
    #[serde(rename = "type")]
    pub kind: String,
    pub category: Option<String>,
    pub reason: Option<String>,
    pub reporter_email: Option<String>,
    pub reported_at: DateTime<Utc>,
    /// `open`, `upheld` or `dismissed`.
    pub status: String,
    pub decided_at: Option<DateTime<Utc>>,
    pub reported_content: Value,
}

/// Who reported the content and why stays out: it would expose the reporter
/// (Art. 15(4) GDPR, § 29(1) BDSG).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportAboutYou {
    #[serde(rename = "type")]
    pub kind: String,
    /// Filed by the automatic check of uploads, not by a member.
    pub automatic: bool,
    /// How likely that check found the file to break the rules, 0 to 1.
    pub screening_score: Option<f32>,
    pub reported_at: DateTime<Utc>,
    /// `open`, `upheld` or `dismissed`.
    pub status: String,
    pub decided_at: Option<DateTime<Utc>>,
    pub reported_content: Value,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityExport {
    pub passkeys: Vec<PasskeyRecord>,
    pub recovery_codes: Vec<RecoveryCodeRecord>,
    pub sessions: Vec<Session>,
    pub connected_assistants: Vec<ConnectedAgentDto>,
    pub push_devices: Vec<PushDevice>,
    pub widgets: Vec<WidgetAccess>,
    pub events: Vec<SecurityEventEntry>,
    pub password_resets: Vec<PasswordReset>,
    pub email_verifications: Vec<EmailVerification>,
    pub email_changes: Vec<EmailChange>,
}

/// An app installation registered for notifications. Its address and key let
/// others send it notifications, so they stay out.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PushDevice {
    /// The session the app is signed in with.
    pub session_id: Uuid,
    pub renewed_at: DateTime<Utc>,
}

/// An app installation whose Home Screen widgets may read what they show. The
/// token they do it with stays out.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetAccess {
    /// The session the app is signed in with.
    pub session_id: Uuid,
    pub renewed_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEntry {
    #[serde(rename = "type")]
    pub kind: String,
    pub meta: Option<Value>,
    pub created_at: DateTime<Utc>,
}
