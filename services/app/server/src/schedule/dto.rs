use super::{personal::PastCourses, timetable::ShortDays};
use crate::{
    common::{
        group_type::{CourseType, SubjectCategory},
        school_week::{AbWeek, AbWeeks, SchoolDays, WeekStart},
    },
    group::dto::ScheduleConfigDto,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

/// The weeks whose changes to fetch; a missing bound leaves that side open.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ScheduleSubsQuery {
    pub from: Option<WeekStart>,
    pub to: Option<WeekStart>,
}

/// A lesson of the weekly timetable. It stays the same lesson from one of the
/// group's timetables to the next as long as its subject or course and its
/// weekday do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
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
    /// The first day it is like this; none since the group's first timetable.
    pub valid_from: Option<NaiveDate>,
    /// The last day it is like this; none while no other timetable follows.
    pub valid_until: Option<NaiveDate>,
}

impl LessonDto {
    /// Whether the timetable of a day has the lesson like this.
    pub fn is_in_effect(&self, date: NaiveDate) -> bool {
        self.valid_from.is_none_or(|first| first <= date)
            && self.valid_until.is_none_or(|last| date <= last)
    }
}

/// The timetable of today. Native apps from before a schedule had a history
/// read it; drop it once no served version predates `TimetablesDto`.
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

/// The group's schedule over time: its timetables, each in effect from its
/// first day until the day before the next one's.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TimetablesDto {
    /// In order; the group always has at least the first.
    pub timetables: Vec<TimetableDto>,
    /// The lessons of all of them. One that a timetable changed is listed
    /// again from then on, under the same id.
    pub lessons: Vec<LessonDto>,
    /// How A and B weeks alternate, for the timetables that have them; none
    /// where no timetable has had any.
    pub ab_weeks: Option<AbWeeks>,
    /// The days with the shorter times of their timetable, if it has any.
    pub short_days: Vec<ShortDaysDto>,
    /// The courses the member took before those they take now, in order.
    pub past_courses: Vec<PastCoursesDto>,
    /// How many lessons of today's timetable a personalized one left out
    /// because they belong to courses the member does not take.
    pub hidden_by_courses: usize,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TimetableDto {
    pub id: Uuid,
    /// None for the group's first, which covers every day before the second.
    pub starts_on: Option<NaiveDate>,
    pub schedule_config: ScheduleConfigDto,
    pub school_days: SchoolDays,
    pub has_ab_weeks: bool,
    /// The day its lessons were first entered.
    pub created_on: NaiveDate,
}

/// A day or run of days with shorter lessons, both dates included.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShortDaysDto {
    pub id: Uuid,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
}

impl From<ShortDays> for ShortDaysDto {
    fn from(days: ShortDays) -> Self {
        Self {
            id: days.id,
            start_date: days.first,
            end_date: days.last,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaveShortDaysDto {
    pub start_date: NaiveDate,
    /// The same as `startDate` for a single day.
    pub end_date: NaiveDate,
}

/// The courses a member took until a day, before they took others.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PastCoursesDto {
    pub last_day: NaiveDate,
    /// The course of each subject they had chosen one of. Either may no longer
    /// exist.
    pub courses: HashMap<Uuid, Uuid>,
}

impl From<PastCourses> for PastCoursesDto {
    fn from(past: PastCourses) -> Self {
        Self {
            last_day: past.last_day,
            courses: past.courses.0,
        }
    }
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
