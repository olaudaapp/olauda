//! The group's week: its schedule with the changes of a week, the times of
//! its periods, its holidays, and what is due on a day.

use super::{GroupArgs, Tools, tasks::AgentTask};
use crate::{
    agents::subject_names::SubjectNames,
    common::{locale::Locale, school_week::WeekStart},
    error::{AppError, AppResult},
    group::{dto::ScheduleConfigDto, service::GroupService},
    holidays::{dto::HolidayDto, handlers::HOLIDAY_YEARS_AROUND_NOW, service::HolidayService},
    schedule::{
        dto::{LessonDto, ScheduleSubsQuery, SubstitutionDto},
        service::ScheduleService,
    },
};
use chrono::{Datelike, Days, NaiveDate, NaiveTime, TimeDelta};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use utoipa::ToSchema;
use uuid::Uuid;

/// How many weeks of schedule changes the schedule shows, this one included.
const SCHEDULE_CHANGE_WEEKS: u64 = 3;
/// How many days one get_day may cover: two school weeks.
const MAX_DAYS: u8 = 14;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GetDayArgs {
    pub group_id: Uuid,
    /// The first day, `YYYY-MM-DD`; today when left out.
    pub date: Option<NaiveDate>,
    /// How many days from there, 1 to 14; one when left out.
    pub days: Option<u8>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListHolidaysArgs {
    pub group_id: Uuid,
    /// This year when left out.
    pub year: Option<i32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentSchedule {
    first_period_starts: String,
    period_minutes: i32,
    periods_per_day: i32,
    lessons: Vec<AgentLesson>,
    changes: Vec<AgentScheduleChange>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentLesson {
    id: Uuid,
    /// 1 for Monday to 5 for Friday.
    weekday: i32,
    period: i32,
    /// How many periods it lasts.
    periods: i32,
    /// `HH:MM`
    starts: Option<String>,
    ends: Option<String>,
    subject: Option<String>,
    course: Option<String>,
    room: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentScheduleChange {
    week_starting: NaiveDate,
    lesson_id: Uuid,
    cancelled: bool,
    weekday: Option<i32>,
    period: Option<i32>,
    subject: Option<String>,
    room: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentDays {
    days: Vec<AgentDay>,
    /// The holidays could not be looked up just now; a day may be one anyway.
    holidays_unknown: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentDay {
    date: NaiveDate,
    /// 1 for Monday to 7 for Sunday.
    weekday: u32,
    /// The holiday the day falls in; its lessons don't take place.
    holiday: Option<String>,
    lessons: Vec<AgentDayLesson>,
    tasks_due: Vec<AgentTask>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentDayLesson {
    period: i32,
    periods: i32,
    starts: Option<String>,
    ends: Option<String>,
    subject: Option<String>,
    course: Option<String>,
    room: Option<String>,
    /// A change of the week moved it, or gave it another subject or room.
    changed: bool,
    cancelled: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentHoliday {
    name: String,
    /// `public` or `school`.
    kind: crate::common::open_holidays::HolidayKind,
    first_day: NaiveDate,
    last_day: NaiveDate,
}

impl Tools<'_> {
    pub(super) async fn get_schedule(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let groups = GroupService::from_state(self.state);
        let schedules = ScheduleService::from_state(self.state);
        let this_monday = monday_of(self.today(group.tenant_id).await?);
        let weeks = week_range(
            this_monday,
            this_monday + Days::new(7 * (SCHEDULE_CHANGE_WEEKS - 1)),
        );
        let (summary, schedule, subs, names) = tokio::try_join!(
            groups.get_group(&group),
            schedules.get_schedule(group.tenant_id, Some(self.user_id())),
            schedules.get_subs(group.tenant_id, weeks),
            self.subject_names(),
        )?;

        let config = summary.schedule_config;
        Ok(AgentSchedule {
            lessons: schedule
                .lessons
                .into_iter()
                .map(|lesson| {
                    let (starts, ends) =
                        lesson_times(&config, lesson.day, lesson.slot, lesson.duration);
                    AgentLesson {
                        id: lesson.id,
                        weekday: lesson.day,
                        period: lesson.slot,
                        periods: lesson.duration,
                        starts,
                        ends,
                        subject: lesson.subject_name.as_deref().map(|s| names.subject(s)),
                        course: lesson.course_name.as_deref().map(|c| names.course(c)),
                        room: lesson.room,
                    }
                })
                .collect(),
            changes: subs
                .into_iter()
                .map(|sub| AgentScheduleChange {
                    week_starting: sub.week_start,
                    lesson_id: sub.lesson_id,
                    cancelled: sub.cancelled,
                    weekday: sub.day,
                    period: sub.slot,
                    subject: sub.subject.as_deref().map(|s| names.subject(s)),
                    room: sub.room,
                })
                .collect(),
            first_period_starts: config.start_time,
            period_minutes: config.lesson_duration_mins,
            periods_per_day: config.total_slots,
        })
    }

    pub(super) async fn get_day(&self, args: GetDayArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let day_count = args.days.unwrap_or(1);
        if !(1..=MAX_DAYS).contains(&day_count) {
            return Err(AppError::bad_request("days must be between 1 and 14."));
        }
        let first = match args.date {
            Some(date) => date,
            None => self.today(group.tenant_id).await?,
        };
        let last = first + Days::new(u64::from(day_count) - 1);

        let groups = GroupService::from_state(self.state);
        let schedules = ScheduleService::from_state(self.state);
        let (summary, schedule, subs, names, locale, current, archived) = tokio::try_join!(
            groups.get_group(&group),
            schedules.get_schedule(group.tenant_id, Some(self.user_id())),
            schedules.get_subs(
                group.tenant_id,
                week_range(monday_of(first), monday_of(last))
            ),
            self.subject_names(),
            self.locale(),
            self.tasks_of(group.tenant_id, false, None, None),
            self.tasks_of(group.tenant_id, true, None, None),
        )?;
        let (holidays, holidays_unknown) =
            match self.holidays_between(group.tenant_id, first, last).await {
                Ok(holidays) => (holidays, false),
                Err(error) => {
                    tracing::warn!("Holidays not looked up for an assistant: {error}");
                    (Vec::new(), true)
                }
            };

        let config = summary.schedule_config;
        let mut tasks: Vec<AgentTask> = current.into_iter().chain(archived).collect();
        tasks.sort_by_key(|task| task.due_date);

        let days = first
            .iter_days()
            .take(usize::from(day_count))
            .map(|date| {
                let holiday = holidays
                    .iter()
                    .find(|holiday| holiday.start_date <= date && date <= holiday.end_date)
                    .map(|holiday| localized(&holiday.name, locale));
                let lessons = if holiday.is_some() {
                    Vec::new()
                } else {
                    lessons_on(date, &schedule.lessons, &subs)
                        .into_iter()
                        .map(|lesson| day_lesson(&config, lesson, names))
                        .collect()
                };
                AgentDay {
                    date,
                    weekday: date.weekday().number_from_monday(),
                    holiday,
                    lessons,
                    tasks_due: Vec::new(),
                }
            })
            .collect::<Vec<_>>();

        let mut days = days;
        for task in tasks {
            if let Some(day) = days.iter_mut().find(|day| day.date == task.due_date)
                && !day.tasks_due.iter().any(|due| due.id == task.id)
            {
                day.tasks_due.push(task);
            }
        }

        Ok(AgentDays {
            days,
            holidays_unknown,
        })
    }

    pub(super) async fn list_holidays(&self, args: ListHolidaysArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let this_year = self.today(group.tenant_id).await?.year();
        let year = args.year.unwrap_or(this_year);
        if (year - this_year).abs() > HOLIDAY_YEARS_AROUND_NOW {
            return Err(AppError::bad_request(
                "Holidays are only known for the years around this one.",
            ));
        }
        let holidays = HolidayService::from_state(self.state);
        let (holidays, locale) = tokio::try_join!(
            holidays.group_holidays(group.tenant_id, year),
            self.locale(),
        )?;
        Ok(holidays
            .into_iter()
            .map(|holiday| AgentHoliday {
                name: localized(&holiday.name, locale),
                kind: holiday.kind,
                first_day: holiday.start_date,
                last_day: holiday.end_date,
            })
            .collect::<Vec<_>>())
    }

    async fn holidays_between(
        &self,
        group_id: Uuid,
        first: NaiveDate,
        last: NaiveDate,
    ) -> AppResult<Vec<HolidayDto>> {
        let holidays = HolidayService::from_state(self.state);
        let years: BTreeSet<i32> = [first.year(), last.year()].into();
        let mut found = Vec::new();
        for year in years {
            found.extend(holidays.group_holidays(group_id, year).await?);
        }
        Ok(found)
    }
}

fn localized(name: &crate::holidays::dto::LocalizedNameDto, locale: Locale) -> String {
    match locale {
        Locale::De => name.de.clone(),
        Locale::En => name.en.clone(),
    }
}

fn week_range(first_monday: NaiveDate, last_monday: NaiveDate) -> ScheduleSubsQuery {
    ScheduleSubsQuery {
        from: WeekStart::try_from(first_monday).ok(),
        to: WeekStart::try_from(last_monday).ok(),
    }
}

pub(super) fn monday_of(day: NaiveDate) -> NaiveDate {
    day - Days::new(u64::from(day.weekday().num_days_from_monday()))
}

/// A lesson as one week's change turns it out.
#[derive(Debug, Clone)]
struct DayLesson<'a> {
    lesson: &'a LessonDto,
    weekday: i32,
    period: i32,
    periods: i32,
    subject: Option<&'a str>,
    room: Option<&'a str>,
    changed: bool,
    cancelled: bool,
}

/// The lessons that take place on `date`, with the changes of its week
/// applied as the app applies them: a lesson has at most one change a week,
/// the latest wins, and a change for one course leaves the others alone.
fn lessons_on<'a>(
    date: NaiveDate,
    lessons: &'a [LessonDto],
    subs: &'a [SubstitutionDto],
) -> Vec<DayLesson<'a>> {
    let monday = monday_of(date);
    let weekday = i32::try_from(date.weekday().number_from_monday()).unwrap_or(0);

    let mut latest: HashMap<Uuid, &SubstitutionDto> = HashMap::new();
    for sub in subs.iter().filter(|sub| sub.week_start == monday) {
        if latest
            .get(&sub.lesson_id)
            .is_none_or(|current| sub.created_at >= current.created_at)
        {
            latest.insert(sub.lesson_id, sub);
        }
    }

    let mut day: Vec<DayLesson<'a>> = lessons
        .iter()
        .map(|lesson| {
            let sub = latest
                .get(&lesson.id)
                .filter(|sub| sub.course_id.is_none_or(|id| Some(id) == lesson.course_id));
            let subject = sub
                .and_then(|sub| sub.subject.as_deref())
                .filter(|subject| !subject.is_empty())
                .or(lesson.subject_name.as_deref());
            let room = sub
                .and_then(|sub| sub.room.as_deref())
                .filter(|room| !room.is_empty())
                .or(lesson.room.as_deref());
            DayLesson {
                lesson,
                weekday: sub.and_then(|sub| sub.day).unwrap_or(lesson.day),
                period: sub.and_then(|sub| sub.slot).unwrap_or(lesson.slot),
                periods: sub.and_then(|sub| sub.duration).unwrap_or(lesson.duration),
                subject,
                room,
                changed: sub.is_some(),
                cancelled: sub.is_some_and(|sub| sub.cancelled),
            }
        })
        .filter(|lesson| lesson.weekday == weekday)
        .collect();
    day.sort_by_key(|lesson| lesson.period);
    day
}

fn day_lesson(
    config: &ScheduleConfigDto,
    lesson: DayLesson<'_>,
    names: SubjectNames,
) -> AgentDayLesson {
    let (starts, ends) = lesson_times(config, lesson.weekday, lesson.period, lesson.periods);
    AgentDayLesson {
        period: lesson.period,
        periods: lesson.periods,
        starts,
        ends,
        subject: lesson.subject.map(|s| names.subject(s)),
        course: lesson
            .lesson
            .course_name
            .as_deref()
            .map(|c| names.course(c)),
        room: lesson.room.map(str::to_owned),
        changed: lesson.changed,
        cancelled: lesson.cancelled,
    }
}

/// When a lesson starts and ends, `HH:MM`, after every period and break
/// before it on its weekday; unknown for a start time that cannot be read.
fn lesson_times(
    config: &ScheduleConfigDto,
    weekday: i32,
    period: i32,
    periods: i32,
) -> (Option<String>, Option<String>) {
    let last = period + periods.max(1) - 1;
    let starts = period_start(config, weekday, period);
    let ends = period_start(config, weekday, last)
        .map(|start| start + TimeDelta::minutes(i64::from(config.lesson_duration_mins)));
    let format = |time: NaiveTime| time.format("%H:%M").to_string();
    (starts.map(format), ends.map(format))
}

/// Periods count from 1; a break is listed under the period it follows, and a
/// weekday with breaks of its own uses only those.
fn period_start(config: &ScheduleConfigDto, weekday: i32, period: i32) -> Option<NaiveTime> {
    let breaks = config.day_breaks.get(&weekday).unwrap_or(&config.breaks);
    let first = NaiveTime::parse_from_str(&config.start_time, "%H:%M").ok()?;
    let minutes: i32 = (1..period)
        .map(|earlier| config.lesson_duration_mins + breaks.get(&earlier).copied().unwrap_or(0))
        .sum();
    Some(first + TimeDelta::minutes(i64::from(minutes)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{DateTime, Utc};
    use std::collections::BTreeMap;

    fn config() -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 8,
            lesson_duration_mins: 45,
            breaks: BTreeMap::from([(2, 20)]),
            day_breaks: BTreeMap::from([(5, BTreeMap::from([(1, 10)]))]),
        }
    }

    fn lesson(id: u128, day: i32, slot: i32, course: Option<u128>) -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(id),
            day,
            slot,
            duration: 1,
            room: Some("A1".to_owned()),
            subject_id: None,
            subject_name: Some("math".to_owned()),
            course_id: course.map(Uuid::from_u128),
            course_name: None,
            is_dalton: false,
        }
    }

    fn change(lesson: u128, week: NaiveDate, at: i64) -> SubstitutionDto {
        SubstitutionDto {
            id: Uuid::new_v4(),
            lesson_id: Uuid::from_u128(lesson),
            course_id: None,
            week_start: week,
            day: None,
            slot: None,
            duration: None,
            subject: None,
            room: None,
            cancelled: false,
            created_at: DateTime::<Utc>::from_timestamp(at, 0).unwrap(),
        }
    }

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    #[test]
    fn periods_start_after_the_periods_and_breaks_before_them() {
        assert_eq!(
            lesson_times(&config(), 1, 1, 1),
            (Some("08:00".to_owned()), Some("08:45".to_owned()))
        );
        // 2 × 45 minutes and the 20 minute break after period 2.
        assert_eq!(lesson_times(&config(), 1, 3, 2).0.as_deref(), Some("09:50"));
        assert_eq!(lesson_times(&config(), 1, 3, 2).1.as_deref(), Some("11:20"));
        // Friday has breaks of its own.
        assert_eq!(lesson_times(&config(), 5, 3, 1).0.as_deref(), Some("09:40"));
    }

    #[test]
    fn a_day_has_its_weekdays_lessons_in_period_order() {
        let lessons = [
            lesson(1, 1, 3, None),
            lesson(2, 1, 1, None),
            lesson(3, 2, 1, None),
        ];
        let monday = date("2026-11-23");

        let day = lessons_on(monday, &lessons, &[]);
        assert_eq!(
            day.iter().map(|l| l.lesson.id).collect::<Vec<_>>(),
            [Uuid::from_u128(2), Uuid::from_u128(1)]
        );
        assert!(lessons_on(date("2026-11-29"), &lessons, &[]).is_empty());
    }

    #[test]
    fn the_latest_change_of_the_week_applies() {
        let lessons = [lesson(1, 1, 1, None)];
        let monday = date("2026-11-23");
        let mut moved = change(1, monday, 10);
        moved.day = Some(2);
        let mut cancelled = change(1, monday, 20);
        cancelled.cancelled = true;
        let mut next_week = change(1, date("2026-11-30"), 30);
        next_week.room = Some("B2".to_owned());

        let subs = [moved, cancelled, next_week];
        let day = lessons_on(monday, &lessons, &subs);
        assert_eq!(day.len(), 1);
        assert!(day[0].cancelled && day[0].changed);
        assert_eq!(day[0].room, Some("A1"));
    }

    #[test]
    fn a_moved_lesson_appears_on_its_new_day() {
        let lessons = [lesson(1, 1, 1, None)];
        let monday = date("2026-11-23");
        let mut moved = change(1, monday, 10);
        moved.day = Some(3);
        moved.slot = Some(5);
        let subs = [moved];

        assert!(lessons_on(monday, &lessons, &subs).is_empty());
        let wednesday = lessons_on(date("2026-11-25"), &lessons, &subs);
        assert_eq!(wednesday[0].period, 5);
    }

    #[test]
    fn a_change_for_one_course_leaves_the_others_alone() {
        let lessons = [lesson(1, 1, 1, Some(7))];
        let monday = date("2026-11-23");
        let mut other_course = change(1, monday, 10);
        other_course.course_id = Some(Uuid::from_u128(8));
        other_course.cancelled = true;

        let subs = [other_course];
        let day = lessons_on(monday, &lessons, &subs);
        assert!(!day[0].cancelled && !day[0].changed);
    }
}
