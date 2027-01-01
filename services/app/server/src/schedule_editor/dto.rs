use crate::{
    common::{
        group_type::{CourseType, SubjectCategory},
        patch,
        school_week::{AbWeek, AbWeeks, SchoolDays},
    },
    schedule::dto::ScheduleConfigDto,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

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
    /// The revision of the schedule that was edited. The save is refused once
    /// it has a newer one; without it, it replaces whatever is there.
    pub revision: Option<i32>,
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

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ImportScheduleQuery {
    /// The timetable whose times fill in what the image does not show; today's
    /// by default.
    pub timetable_id: Option<Uuid>,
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
    /// Subjects of the image that the group does not have, by built-in key or
    /// name (populated only when the caller cannot create subjects).
    pub unmatched_subjects: Vec<String>,
    /// Number of lessons omitted because their subject did not match any
    /// subject in the group.
    pub skipped_lessons: usize,
    /// Set when the imported timetable uses more periods per day than the
    /// group's current configuration.
    pub suggested_total_slots: Option<i32>,
}
