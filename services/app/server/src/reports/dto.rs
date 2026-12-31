use crate::{
    assets::dto::FileDto,
    items::category::{ItemCategory, ItemType},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// What was reported: a task, a note, or a single file, by a member or by
/// automatic screening.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum ReportType {
    Task,
    Note,
    Media,
}

/// What a member says a report is about, picked from a fixed list. Anything
/// else they describe in the report's reason.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum ReportCategory {
    /// Spam or advertising.
    Spam,
    /// Insults, hate or discrimination.
    Offensive,
    /// Bullying or harassment of a person.
    Bullying,
    /// Someone's personal information, such as an address or a phone number.
    PersonalInfo,
    /// Sexual or violent content.
    Explicit,
}

/// Open until a superadmin decides: upheld when the content was deleted,
/// with or without banning its author, dismissed when it may stay.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type,
)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum ReportStatus {
    #[default]
    Open,
    Upheld,
    Dismissed,
}

/// Who filed a report: a person, whether in the group or shown the content by
/// a link, or automatic media screening.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum ReportSource {
    Member,
    Automatic,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(rename_all = "camelCase")]
pub struct ReportsQuery {
    #[serde(default)]
    #[param(inline)]
    pub status: ReportStatus,
    /// Left out for both.
    #[param(inline)]
    pub source: Option<ReportSource>,
}

/// What a superadmin does about a report. Deleting the content upholds it;
/// banning its author deletes the content as well, also where it was deleted
/// before without a ban.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum ReportAction {
    /// The content may stay.
    Dismiss,
    DeleteContent,
    BanAuthor,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportDecisionDto {
    pub action: ReportAction,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportItemDto {
    pub item_id: Uuid,
    /// Reports only this file of the task.
    #[serde(default)]
    pub attachment_id: Option<Uuid>,
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportNoteDto {
    pub note_id: Uuid,
    /// Reports only this file of the note.
    #[serde(default)]
    pub attachment_id: Option<Uuid>,
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportShareDto {
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
    /// Where someone without an account can be reached about the report.
    /// Ignored for anyone signed in.
    #[validate(email, length(max = 254))]
    pub email: Option<String>,
}

/// Where the author of reported content stands, so only an author who can
/// still be banned is offered for it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AuthorStanding {
    /// No account is known for the content, or it was deleted.
    Unknown,
    Member,
    Banned,
    /// Superadmins cannot be banned.
    Superadmin,
}

impl AuthorStanding {
    pub const fn of(known: bool, banned: bool, superadmin: bool) -> Self {
        match (known, banned, superadmin) {
            (false, _, _) => Self::Unknown,
            (true, _, true) => Self::Superadmin,
            (true, true, false) => Self::Banned,
            (true, false, false) => Self::Member,
        }
    }
}

/// The reported task or note as it was when reported, so the report still
/// shows it after it is gone. A note's text is in `item_description`. Of a
/// file a member reported, it has the title, subject and course of the task or
/// note the file was in; of one automatic screening flagged, which may be in
/// none yet, `item_title` is its own name. Snapshots taken by earlier versions
/// lack some fields, which is why most of them may be missing. The files are
/// kept apart, in `report_attachments`, until the report is decided.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportedTaskDto {
    /// The task, the note, or the file's asset.
    pub item_id: Uuid,
    #[serde(default)]
    pub item_title: String,
    pub item_category: Option<ItemCategory>,
    #[serde(default)]
    pub item_type: Option<ItemType>,
    #[serde(default)]
    pub item_subject: String,
    pub item_course: Option<String>,
    #[serde(default)]
    pub item_description: String,
    pub item_due_date: Option<DateTime<Utc>>,
    #[serde(default)]
    pub item_editor_note: String,
    pub item_tenant_id: Option<Uuid>,
    pub creator_email: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportDto {
    pub id: Uuid,
    pub report_type: ReportType,
    /// Filed by automated media screening rather than a member.
    pub automatic: bool,
    /// How likely automatic screening found the file to break the content
    /// policy, from 0 to 1. Automatic reports only.
    pub screening_score: Option<f32>,
    /// What the member picked the report is about. Automatic reports and
    /// earlier ones have none.
    pub category: Option<ReportCategory>,
    /// The member's own words about it.
    pub reason: Option<String>,
    /// Missing for someone without an account.
    pub reported_by: Option<Uuid>,
    /// Someone without an account may leave none.
    pub reporter_email: Option<String>,
    pub reported_at: DateTime<Utc>,
    pub status: ReportStatus,
    pub decided_at: Option<DateTime<Utc>>,
    /// The superadmin who decided, while their account exists.
    pub decided_by_email: Option<String>,
    pub author_id: Option<Uuid>,
    pub author_standing: AuthorStanding,
    /// Other pieces of this author's content with an upheld report.
    pub author_upheld_count: i64,
    /// This reporter's other reports that were dismissed; 0 without a
    /// reporter account.
    pub reporter_dismissed_count: i64,
    /// The group the content belongs to, while it exists.
    pub group_name: Option<String>,
    #[serde(flatten)]
    pub task: ReportedTaskDto,
    /// The content's files when it was reported, in their order. They are
    /// kept only while the report is open.
    pub item_attachments: Vec<FileDto>,
    /// The reported content no longer exists; only its snapshot is left.
    pub content_deleted: bool,
}

/// The reports of one status, from one source or both, at most a page of
/// them, with how many there are in all.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportPageDto {
    pub items: Vec<ReportDto>,
    pub total: i64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_unknown_author_outranks_every_other_standing() {
        assert_eq!(
            AuthorStanding::of(false, true, true),
            AuthorStanding::Unknown
        );
    }

    #[test]
    fn a_superadmin_is_never_offered_for_a_ban() {
        assert_eq!(
            AuthorStanding::of(true, true, true),
            AuthorStanding::Superadmin
        );
        assert_eq!(
            AuthorStanding::of(true, false, true),
            AuthorStanding::Superadmin
        );
    }

    #[test]
    fn a_member_is_banned_or_not() {
        assert_eq!(
            AuthorStanding::of(true, true, false),
            AuthorStanding::Banned
        );
        assert_eq!(
            AuthorStanding::of(true, false, false),
            AuthorStanding::Member
        );
    }
}
