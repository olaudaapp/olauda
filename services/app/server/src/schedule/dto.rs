use crate::{
    common::{
        group_type::{CourseType, SubjectCategory},
        school_week::{AbWeek, AbWeeks, WeekStart},
    },
    group::dto::ScheduleConfigDto,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

/// The weeks whose changes to fetch; a missing bound leaves that side open.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ScheduleSubsQuery {
    pub from: Option<WeekStart>,
    pub to: Option<WeekStart>,
}

/// A lesson of the weekly timetable.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LessonDto {
    pub id: Uuid,
    /// 1 for Monday to 7 for Sunday.
    pub day: i32,
    pub slot: i32,
    /// How many slots the lesson spans.
    pub duration: i32,
    pub room: Option<String>,
    pub subject_id: Option<Uuid>,
    pub subject_name: Option<String>,
    /// Set when the lesson belongs to one course of its subject only.
    pub course_id: Option<Uuid>,
    pub course_name: Option<String>,
    pub is_dalton: bool,
    /// Set when the lesson takes place only in A or only in B weeks.
    pub ab_week: Option<AbWeek>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleDto {
    pub lessons: Vec<LessonDto>,
    /// How A and B weeks alternate; none in a group without them.
    pub ab_weeks: Option<AbWeeks>,
    /// How many lessons a personalized timetable left out because they belong
    /// to courses the member does not take.
    pub hidden_by_courses: usize,
}

/// The member's calendar feed of the schedule.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CalendarFeedDto {
    /// The address calendar apps subscribe to; none until the member asks
    /// for one.
    pub url: Option<String>,
}

/// A change to one week: a lesson cancelled, moved or added.
#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SubstitutionDto {
    pub id: Uuid,
    /// The regular lesson it changes.
    pub lesson_id: Uuid,
    pub course_id: Option<Uuid>,
    pub week_start: NaiveDate,
    pub day: Option<i32>,
    pub slot: Option<i32>,
    pub duration: Option<i32>,
    pub subject: Option<String>,
    pub room: Option<String>,
    pub cancelled: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CourseDto {
    pub id: Uuid,
    pub name: String,
    pub course_type: Option<CourseType>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SubjectDto {
    pub id: Uuid,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub name: String,
    pub category: SubjectCategory,
    pub is_dalton: bool,
    pub courses: Vec<CourseDto>,
}

/// One lesson extracted from an uploaded timetable image, ready to load into
/// the schedule editor draft for review.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedLessonDto {
    pub day: i32,
    pub slot: i32,
    pub duration: i32,
    pub room: Option<String>,
    pub subject_id: Option<Uuid>,
    pub subject_name: Option<String>,
    pub course_id: Option<Uuid>,
    pub course_name: Option<String>,
    pub is_dalton: bool,
    pub ab_week: Option<AbWeek>,
}

/// Which parts of the daily schedule layout were deciphered from the uploaded
/// image rather than falling back to defaults or existing settings.
#[derive(Debug, Clone, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DetectedScheduleConfigDto {
    pub start_time: bool,
    pub lesson_duration_mins: bool,
    pub total_slots: bool,
    pub breaks: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScheduleDto {
    pub lessons: Vec<ImportedLessonDto>,
    /// Resolved schedule configuration combining deciphered times, breaks, and
    /// period count with defaults (or the group's current settings) for
    /// anything not shown in the image.
    pub schedule_config: ScheduleConfigDto,
    pub detected_config: DetectedScheduleConfigDto,
    /// Names (built-in keys or custom names) of subjects automatically created
    /// from the image so lessons can reference them immediately.
    pub created_subjects: Vec<String>,
    /// Number of courses automatically created from the image.
    pub created_courses: usize,
    /// Subject labels spotted in the image that did not match any subject in
    /// the group yet (populated only when the caller cannot create subjects).
    pub unmatched_subjects: Vec<String>,
    /// Number of lessons omitted because their subject did not match any
    /// subject in the group.
    pub skipped_lessons: usize,
    /// Set when the imported timetable uses more periods per day than the
    /// group's current configuration.
    pub suggested_total_slots: Option<i32>,
}
