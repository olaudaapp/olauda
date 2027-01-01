use super::{personal::PastCourses, timetable::ShortDays};
use crate::common::{
    group_type::{CourseType, SubjectCategory},
    school_week::{AbWeek, AbWeeks, SchoolDays, WeekStart},
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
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
    /// Goes up with every change to the timetables, for
    /// `ReplaceScheduleDto::revision`.
    pub revision: i32,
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
