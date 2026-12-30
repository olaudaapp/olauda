use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

use crate::holidays::dto::HolidayRegionDto;

use crate::common::{
    group_type::{CourseType, GroupType, SubjectCategory},
    kept_days::KeptDays,
    link_token::LinkToken,
    locale::Locale,
    patch,
    permission::{GroupPermissions, Permission},
    role::{MemberRole, Role},
    school_rules::CourseNames,
    school_week::{AbWeek, AbWeeks, SchoolDays, WeekStart},
};

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateGroupDto {
    pub group_name: String,
    /// An upload from `/uploads/group-avatar`.
    pub avatar_id: Option<Uuid>,
    #[serde(default)]
    pub group_type: GroupType,
    #[serde(default)]
    pub dalton_enabled: bool,
    pub holiday_region: Option<HolidayRegionDto>,
    /// Whether to limit how many written exams a student has on one day. Left
    /// out, the school law of the group's region decides, now and later.
    pub limits_exams: Option<bool>,
}

/// A group as the client sees it, including what the caller may do in it, so
/// the UI never has to re-derive permissions from the raw matrix.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupSummaryDto {
    pub id: Uuid,
    pub name: String,
    pub owner_id: Uuid,
    pub role: Role,
    /// The times of today's timetable. Native apps from before a schedule had
    /// a history read them; the others take each day's from `TimetablesDto`.
    pub schedule_config: ScheduleConfigDto,
    /// The weekdays the group has school on, from 1 for Monday to 7 for
    /// Sunday, in order: under today's timetable or one still to come.
    pub school_days: SchoolDays,
    pub avatar_url: Option<String>,
    /// Resolved against the defaults, so clients never need to know them.
    pub permissions: GroupPermissions,
    pub group_type: GroupType,
    pub dalton_enabled: bool,
    /// Whether Google Gemini may process what members who allow it add. Without
    /// it, files are stored as they are and no AI feature works in the group.
    pub ai_processing: bool,
    /// What the courses of an Abitur group are called where its school is.
    pub course_names: CourseNames,
    /// How many written exams a student has on one day at most, so that one
    /// more is asked about; `null` if the group doesn't limit them.
    pub exam_limit: Option<i16>,
    /// For how long the group keeps its tasks and schedule changes.
    pub kept_days: KeptDays,
    /// Where the group's school is, which decides its holidays; unknown if unset.
    pub holiday_region: Option<HolidayRegionDto>,
    /// IANA name of the zone where the group's days begin and end, such as when
    /// a checked task drops into the archive. Follows the holiday region.
    pub time_zone: String,
    pub effective_permissions: Vec<Permission>,
    pub course_setup: CourseSetup,
    /// Whether this group's views show only the member's own courses.
    pub personalized: bool,
    /// A superadmin banned the group: only superadmins can still open it.
    pub banned: bool,
    /// The caller may read the group but not change anything in it.
    pub muted: bool,
    /// Whether the caller gets this group's notifications in the native apps.
    pub notifications: bool,
}

/// Where the caller stands with picking their courses in a group.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum CourseSetup {
    /// Picked or skipped; the group's pages show only the chosen courses.
    Done,
    /// The group offers courses the member has not been asked about yet.
    Pending,
    /// Nothing to pick, or the caller is not a member.
    NotNeeded,
}

impl CourseSetup {
    pub fn of(done: bool, offers_course_choice: bool) -> Self {
        match (done, offers_course_choice) {
            (true, _) => Self::Done,
            (false, true) => Self::Pending,
            (false, false) => Self::NotNeeded,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupStatusDto {
    pub authenticated: bool,
    pub groups: Vec<GroupSummaryDto>,
    /// Where the app opens after sign-in; never used to scope a request.
    pub landing_group_id: Option<Uuid>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupMemberDto {
    pub user_id: Uuid,
    pub name: String,
    /// The name under the field native apps read before names could be
    /// changed; drop it once no served version predates that.
    pub generated_name: String,
    pub avatar_url: Option<String>,
    pub role: MemberRole,
    pub joined_at: DateTime<Utc>,
    /// What the requesting user may change this member's role to.
    pub assignable_roles: Vec<MemberRole>,
    /// Whether the requesting user may remove this member.
    pub can_remove: bool,
    /// Left out unless the requesting user may mute this member: a mute is
    /// between the member and the group's moderators.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub muted: Option<bool>,
    /// Whether the requesting user may mute or unmute this member.
    pub can_mute: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct BannedMemberDto {
    pub user_id: Uuid,
    pub name: String,
    /// The name under the field native apps read before names could be
    /// changed; drop it once no served version predates that.
    pub generated_name: String,
    pub avatar_url: Option<String>,
    pub banned_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct InviteCreatedDto {
    /// The secret the invite link carries.
    pub token: String,
}

/// What an invite link shows before joining. The group's id is only revealed
/// to members, so the preview stays anonymous for everyone else.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct InvitePreviewDto {
    pub group_name: String,
    pub avatar_url: Option<String>,
    pub member_count: i64,
    pub already_member: bool,
    pub group_id: Option<Uuid>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct InviteAcceptedDto {
    pub group_id: Uuid,
    /// The user was a member before, so joining used nothing up.
    pub already_member: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateJoinRequestDto {
    /// 12 letters and digits the app made up for the link.
    #[schema(value_type = String)]
    pub token: LinkToken,
    /// As many more that stay on the device. They prove later on that whoever
    /// joins is the one who asked.
    #[schema(value_type = String)]
    pub secret: LinkToken,
    /// The share link that showed them the group.
    #[schema(value_type = String)]
    pub share_token: LinkToken,
    pub language: Locale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum JoinRequestStatus {
    /// Nobody allowed it yet.
    Waiting,
    /// Whoever asked may join.
    Allowed,
    Joined,
}

/// What the link of someone who asks to join shows.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JoinRequestDto {
    pub group_name: String,
    pub avatar_url: Option<String>,
    pub status: JoinRequestStatus,
    /// The caller made the request while signed in. One made signed out is
    /// known only to the device that keeps its secret.
    pub asked_by_viewer: bool,
    pub viewer_may_allow: bool,
    /// Only for members.
    pub group_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AcceptJoinRequestDto {
    #[schema(value_type = Option<String>)]
    pub secret: Option<LinkToken>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JoinRequestAcceptedDto {
    pub group_id: Uuid,
    pub already_member: bool,
    /// The task they were shown, while it exists.
    pub task_id: Option<Uuid>,
    /// The note they were shown, while it exists.
    pub note_id: Option<Uuid>,
}

/// An invite as moderators review it. The token is only handed out while the
/// invite can still be used. One for several people says how many joined with
/// it, but not who.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupInviteDto {
    pub id: Uuid,
    pub token: Option<String>,
    pub created_by: Option<Uuid>,
    pub created_by_name: Option<String>,
    pub created_by_avatar_url: Option<String>,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    /// How many people may join with it: one, unless it is the group's shared
    /// invite.
    pub max_uses: i32,
    pub use_count: i32,
    /// When the last person it admits joined.
    pub used_at: Option<DateTime<Utc>>,
    pub used_by: Option<Uuid>,
    pub used_by_name: Option<String>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub revoked_by: Option<Uuid>,
    pub revoked_by_name: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TransferOwnershipDto {
    pub target_user_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ChangeMemberRoleDto {
    pub role: Role,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct RemoveMemberQuery {
    /// Also keeps the member from joining again.
    #[serde(default)]
    pub ban: bool,
}

/// Only the sent settings change.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGroupSettingsDto {
    pub name: Option<String>,
    /// An upload from `/uploads/avatar`; `null` removes the picture.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<Uuid>)]
    pub avatar_id: Option<Option<Uuid>>,
    pub group_type: Option<GroupType>,
    pub dalton_enabled: Option<bool>,
    pub ai_processing: Option<bool>,
    /// Whether to limit how many written exams a student has on one day,
    /// whatever the school law of the group's region says.
    pub limits_exams: Option<bool>,
    /// Two years only for a group of the upper school. What is older is
    /// deleted within a day.
    pub kept_days: Option<KeptDays>,
    /// The weekdays the group has school on, in today's timetable and every
    /// later one. Lessons on a day left out are kept, unseen, until it is a
    /// school day again.
    pub school_days: Option<SchoolDays>,
    /// `null` forgets where the group is, so its schedule shows no holidays.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<HolidayRegionDto>)]
    pub holiday_region: Option<Option<HolidayRegionDto>>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReplaceScheduleDto {
    /// The timetable that was edited. Native apps from before a schedule had a
    /// history leave it out: they edit today's, and what they save holds from
    /// today on.
    pub timetable_id: Option<Uuid>,
    /// The day from which the lessons and times hold, as a timetable of their
    /// own in place of the edited one. Without it, they correct the edited one
    /// itself, on all of its days.
    pub starts_on: Option<NaiveDate>,
    pub lessons: Vec<ScheduleLessonDto>,
    pub schedule_config: ScheduleConfigDto,
    /// Left out, the timetable keeps its school days.
    pub school_days: Option<SchoolDays>,
    /// `null` turns A and B weeks off. Left out, the timetable keeps them as
    /// they are.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<AbWeeks>)]
    pub ab_weeks: Option<Option<AbWeeks>>,
}

/// The layout of the school day in a group that has no lessons yet.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleTimesDto {
    pub schedule_config: ScheduleConfigDto,
    pub school_days: SchoolDays,
    /// `null` turns A and B weeks off. Left out, the group keeps them as they
    /// are.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<AbWeeks>)]
    pub ab_weeks: Option<Option<AbWeeks>>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SavedScheduleDto {
    /// The timetable the lessons are in: a new one, or the edited one.
    pub timetable_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MoveTimetableDto {
    pub starts_on: NaiveDate,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaveAbWeeksDto {
    /// How A and B weeks alternate; `null` turns them off. Lessons keep what
    /// they have then, for when the group turns them on again.
    #[serde(deserialize_with = "Option::deserialize")]
    #[schema(required = true)]
    pub ab_weeks: Option<AbWeeks>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleLessonDto {
    /// Left out for a new lesson.
    pub id: Option<Uuid>,
    pub day: i32,
    pub slot: i32,
    pub duration: i32,
    pub room: Option<String>,
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    #[serde(default)]
    pub is_dalton: bool,
    /// `null` for a lesson of every week. Native apps that predate A and B
    /// weeks leave it out, which keeps what the lesson has.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<AbWeek>)]
    pub ab_week: Option<Option<AbWeek>>,
}

/// When the school day starts and how its slots and breaks are laid out.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleConfigDto {
    /// `HH:MM`
    pub start_time: String,
    pub total_slots: i32,
    pub lesson_duration_mins: i32,
    /// Minutes of break after a slot, on every day without breaks of its own.
    #[serde(default)]
    pub breaks: BTreeMap<i32, i32>,
    /// The days whose breaks differ, each with all of its breaks.
    #[serde(default)]
    pub day_breaks: BTreeMap<i32, BTreeMap<i32, i32>>,
    /// The times of a short day; none in a group without short days.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub short_day: Option<ShortDayTimesDto>,
}

/// When the same periods start and end on a short day, such as in a heat wave.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShortDayTimesDto {
    /// `HH:MM`
    pub start_time: String,
    pub lesson_duration_mins: i32,
    /// Minutes of break after a slot.
    #[serde(default)]
    pub breaks: BTreeMap<i32, i32>,
}

impl ShortDayTimesDto {
    /// The configuration as it is on a short day, whichever weekday that is.
    pub fn applied_to(&self, config: &ScheduleConfigDto) -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: self.start_time.clone(),
            total_slots: config.total_slots,
            lesson_duration_mins: self.lesson_duration_mins,
            breaks: self.breaks.clone(),
            day_breaks: BTreeMap::new(),
            short_day: None,
        }
    }
}

impl Default for ScheduleConfigDto {
    /// Matches the column default new groups get.
    fn default() -> Self {
        Self {
            start_time: "08:00".to_owned(),
            total_slots: 8,
            lesson_duration_mins: 45,
            breaks: BTreeMap::new(),
            day_breaks: BTreeMap::new(),
            short_day: None,
        }
    }
}

impl ScheduleConfigDto {
    /// Only the validated schedule editor writes the stored configuration, so
    /// one that cannot be read is a bug; the group still gets a usable day.
    pub fn from_stored(stored: serde_json::Value) -> Self {
        serde_json::from_value(stored).unwrap_or_else(|err| {
            tracing::error!("Unreadable schedule configuration: {err}");
            Self::default()
        })
    }
}

/// The one change a lesson carries in one week, replacing whatever change it
/// had that week before.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleSubDto {
    pub lesson_id: Uuid,
    pub week_start: WeekStart,
    pub course_id: Option<Uuid>,
    pub day: Option<i32>,
    pub slot: Option<i32>,
    pub duration: Option<i32>,
    pub subject: Option<String>,
    pub room: Option<String>,
    pub cancelled: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubjectDto {
    pub name: String,
    /// The group type's default when left out.
    pub category: Option<SubjectCategory>,
    #[serde(default)]
    pub is_dalton: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubjectDto {
    pub name: Option<String>,
    pub category: Option<SubjectCategory>,
    pub is_dalton: Option<bool>,
}

/// Only the permissions to change; the others keep their current role.
#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGroupPermissionsDto {
    #[validate(custom(function = "validate_required_roles"))]
    pub permissions: BTreeMap<Permission, Role>,
}

fn validate_required_roles(
    permissions: &BTreeMap<Permission, Role>,
) -> Result<(), validator::ValidationError> {
    if permissions
        .iter()
        .all(|(permission, role)| permission.accepts(*role))
    {
        Ok(())
    } else {
        Err(validator::ValidationError::new("role_not_accepted"))
    }
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateCourseDto {
    pub name: String,
    pub course_type: Option<CourseType>,
}

/// A course keeps its type when none is sent.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCourseDto {
    pub name: String,
    pub course_type: Option<CourseType>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_schedule_configurations_read_back() {
        let stored = serde_json::json!({
            "breaks": { "2": 25 },
            "startTime": "07:45",
            "totalSlots": 9,
            "lessonDurationMins": 45,
        });
        let config = ScheduleConfigDto::from_stored(stored);

        assert_eq!(config.start_time, "07:45");
        assert_eq!(config.breaks.get(&2), Some(&25));
        assert!(config.day_breaks.is_empty());
    }
}
