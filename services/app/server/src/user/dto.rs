use crate::{
    common::{locale::Locale, patch, role::Role, theme::Theme},
    items::solution::SolutionLength,
};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

/// What the user agent leaves out about the device the app was opened on.
#[derive(Debug, Default, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PageLoadDto {
    /// iPadOS Safari presents itself as a Mac; a touch screen tells them apart.
    #[serde(default)]
    pub touch_screen: bool,
}

/// How others see the user. Only what is sent changes.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProfileDto {
    pub name: Option<String>,
    /// An upload from `/uploads/user-avatar`; `null` removes the picture.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<Uuid>)]
    pub avatar_id: Option<Option<Uuid>>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePersonalizationDto {
    pub personalized: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGroupNotificationsDto {
    /// Whether the member gets this group's notifications at all.
    pub notifications: bool,
}

/// A course the user takes, with the subject it belongs to.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CourseSelectionDto {
    pub subject_id: Uuid,
    pub course_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSetupDto {
    pub courses: Vec<CourseSelectionDto>,
}

/// Where a member moved a task against its natural place: into the archive,
/// or kept in the list although it would have been archived.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum VisibilityStatus {
    Archived,
    Kept,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VisibilityStatusDto {
    pub status: VisibilityStatus,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ItemIdsDto {
    pub item_ids: Vec<Uuid>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VisibilityDto {
    pub archived: Vec<Uuid>,
    pub kept: Vec<Uuid>,
}

/// Hints a user can hide for good. Each page keeps its own entry, so hiding a
/// hint on one page leaves it in place on the others.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
#[expect(
    clippy::enum_variant_names,
    reason = "the names are stored in preferences and named in routes"
)]
pub enum DismissibleNotice {
    PersonalizedTasks,
    PersonalizedSchedule,
    PersonalizedNotes,
}

impl DismissibleNotice {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::PersonalizedTasks => "personalizedTasks",
            Self::PersonalizedSchedule => "personalizedSchedule",
            Self::PersonalizedNotes => "personalizedNotes",
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct NoticePath {
    pub notice: DismissibleNotice,
}

/// The settings a request changes; omitted ones keep their stored value. Every
/// field has a closed type, so the stored preferences stay small and readable
/// by whatever reads them.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<Theme>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub language: Option<Locale>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tasks: Option<TaskPreferencesDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schedule: Option<SchedulePreferencesDto>,
    // Native apps built before home was renamed still send its old names;
    // drop each alias once no served version predates the rename.
    #[serde(
        skip_serializing_if = "Option::is_none",
        alias = "overview",
        alias = "dashboard"
    )]
    pub home: Option<HomePreferencesDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ai_processing: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notifications: Option<NotificationPreferencesDto>,
}

/// What the native apps notify about, in every group. Absent means on. The
/// push queries read the stored names (`wants_push`), so they must not change.
#[derive(Debug, Default, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schedule_changes: Option<bool>,
    /// The group's announcements and Olauda's own.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub announcements: Option<bool>,
}

/// When checked tasks leave the list for the archive. The task list query
/// reads the stored names, so they must not change.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum ArchiveCheckedTasks {
    Always,
    AfterDueDate,
    Never,
}

#[derive(Debug, Default, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TaskPreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub archive_checked: Option<ArchiveCheckedTasks>,
    /// How long generated solutions are; the task queries read the stored
    /// name.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub solution_length: Option<SolutionLength>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum NowMarkerTime {
    Remaining,
    Duration,
}

#[derive(Debug, Default, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SchedulePreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub highlight_next_lesson: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub now_marker: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub now_marker_time: Option<NowMarkerTime>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub include_breaks_in_free_time: Option<bool>,
}

#[derive(Debug, Default, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HomePreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tagline: Option<bool>,
}

/// The settings as stored. Settings the user never changed are absent, and
/// the client applies its defaults for them.
#[derive(Debug, Default, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", default)]
pub struct PreferencesDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<Theme>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub language: Option<Locale>,
    pub tasks: TaskPreferencesDto,
    pub schedule: SchedulePreferencesDto,
    pub home: HomePreferencesDto,
    pub notifications: NotificationPreferencesDto,
    pub dismissed_notices: Vec<DismissibleNotice>,
    /// Whether Google Gemini may process what the user adds to a group:
    /// absent until they decide. Without it, uploads and the features Gemini
    /// performs are refused and the checks it runs on tasks are skipped.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ai_processing: Option<bool>,
}

impl PreferencesDto {
    /// Reads the stored settings. Only the server writes them, through the
    /// closed types above, so a value it cannot read is a bug; the user still
    /// gets the defaults rather than an error.
    pub fn from_stored(stored: serde_json::Value) -> Self {
        serde_json::from_value(stored).unwrap_or_else(|err| {
            tracing::error!("Unreadable stored preferences: {err}");
            Self::default()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_notice_names_match_the_route_names() {
        for notice in [
            DismissibleNotice::PersonalizedTasks,
            DismissibleNotice::PersonalizedSchedule,
            DismissibleNotice::PersonalizedNotes,
        ] {
            let parsed: DismissibleNotice =
                serde_json::from_value(serde_json::json!(notice.as_str())).unwrap();
            assert_eq!(parsed, notice);
        }
    }

    #[test]
    fn archive_setting_keeps_the_names_the_task_list_reads() {
        for (setting, stored) in [
            (ArchiveCheckedTasks::Always, "always"),
            (ArchiveCheckedTasks::AfterDueDate, "afterDueDate"),
            (ArchiveCheckedTasks::Never, "never"),
        ] {
            assert_eq!(serde_json::to_value(setting).unwrap(), stored);
        }
    }

    #[test]
    fn notification_settings_keep_the_names_the_push_queries_read() {
        let changed = serde_json::json!({
            "notifications": { "scheduleChanges": false, "announcements": true }
        });
        let dto: UpdatePreferencesDto = serde_json::from_value(changed.clone()).unwrap();
        assert_eq!(serde_json::to_value(dto).unwrap(), changed);
    }

    #[test]
    fn home_setting_is_kept_for_storage() {
        let changed = serde_json::json!({ "home": { "tagline": false } });
        let dto: UpdatePreferencesDto = serde_json::from_value(changed).unwrap();
        let stored = serde_json::to_value(dto).unwrap();
        assert_eq!(stored["home"], serde_json::json!({ "tagline": false }));
    }

    #[test]
    fn home_setting_under_its_old_names_is_stored_under_the_new_one() {
        for old_name in ["overview", "dashboard"] {
            let changed = serde_json::json!({ old_name: { "tagline": false } });
            let dto: UpdatePreferencesDto = serde_json::from_value(changed).unwrap();
            let stored = serde_json::to_value(dto).unwrap();
            assert_eq!(stored["home"], serde_json::json!({ "tagline": false }));
            assert!(stored.get(old_name).is_none());
        }
    }

    #[test]
    fn stored_preferences_read_back_with_their_dismissed_notices() {
        let stored = serde_json::json!({
            "theme": "dark",
            "tasks": { "archiveChecked": "always" },
            "dismissedNotices": ["personalizedSchedule"],
        });
        let preferences = PreferencesDto::from_stored(stored);
        assert_eq!(preferences.theme, Some(Theme::Dark));
        assert_eq!(
            preferences.tasks.archive_checked,
            Some(ArchiveCheckedTasks::Always)
        );
        assert_eq!(
            preferences.dismissed_notices,
            [DismissibleNotice::PersonalizedSchedule]
        );
    }

    #[test]
    fn solution_length_is_stored_under_the_name_the_task_queries_read() {
        let changed = serde_json::json!({ "tasks": { "solutionLength": "brief" } });
        let dto: UpdatePreferencesDto = serde_json::from_value(changed).unwrap();
        let stored = serde_json::to_value(dto).unwrap();
        assert_eq!(
            stored["tasks"],
            serde_json::json!({ "solutionLength": "brief" })
        );
    }

    #[test]
    fn unknown_task_settings_are_refused() {
        let invalid = serde_json::json!({ "tasks": { "archiveChecked": "sometimes" } });
        assert!(serde_json::from_value::<UpdatePreferencesDto>(invalid).is_err());
    }

    #[test]
    fn removed_settings_are_ignored_when_reading_or_updating() {
        let old = serde_json::json!({
            "home": { "tagline": false, "suggestions": false },
            "tasks": {
                "archiveChecked": "never",
                "groupByDueDate": false,
                "archiveOtherCoursesPastDue": false
            }
        });
        let dto: UpdatePreferencesDto = serde_json::from_value(old.clone()).unwrap();
        let stored = serde_json::to_value(dto).unwrap();
        assert_eq!(stored["home"], serde_json::json!({ "tagline": false }));
        assert_eq!(
            stored["tasks"],
            serde_json::json!({ "archiveChecked": "never" })
        );

        let preferences = PreferencesDto::from_stored(old);
        assert_eq!(preferences.home.tagline, Some(false));
        assert_eq!(
            preferences.tasks.archive_checked,
            Some(ArchiveCheckedTasks::Never)
        );
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CurrentUserDto {
    pub id: Uuid,
    pub email: String,
    /// `superadmin` or `user`; group roles come with each group.
    pub role: Role,
    /// The courses the user takes, in every group.
    pub courses: Vec<CourseSelectionDto>,
    pub mfa_enabled: bool,
    /// Google-only accounts have no password until they set one.
    pub has_password: bool,
    pub preferences: PreferencesDto,
    /// What others see the user as, the same in every group.
    pub username: String,
    pub avatar_url: Option<String>,
}
