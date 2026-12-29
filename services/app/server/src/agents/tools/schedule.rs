//! The group's week: its schedule with the changes of a week, the times of
//! its periods, its holidays, and what is due on a day.

use super::{
    GroupArgs, Tools,
    tasks::{AgentTask, TaskFilter},
};
use crate::{
    agents::subject_names::SubjectNames,
    common::{
        open_holidays::HolidayKind,
        school_week::{AbWeek, SchoolDays},
    },
    error::{AppError, AppResult},
    group::dto::ScheduleConfigDto,
    holidays::{dto::HolidayDto, handlers::HOLIDAY_YEARS_AROUND_NOW, service::HolidayService},
    schedule::{
        service::ScheduleService,
        timetable::{
            DayLesson, lesson_span, lessons_on, monday_of, takes_place_in_week, weeks_between,
        },
    },
};
use chrono::{Datelike, Days, NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use utoipa::ToSchema;
use uuid::Uuid;

/// How many weeks of schedule changes the schedule shows, this one included.
const SCHEDULE_CHANGE_WEEKS: u64 = 3;
/// How many days one get_day may cover: two school weeks.
const MAX_DAYS: u8 = 14;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GetDayArgs {
    pub group_id: Uuid,
    /// The first day, `YYYY-MM-DD`; today when left out.
    pub date: Option<NaiveDate>,
    /// How many days from there; one when left out.
    #[schema(minimum = 1, maximum = 14)]
    pub days: Option<u8>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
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
    /// The weekdays with school, from 1 for Monday to 7 for Sunday.
    school_weekdays: SchoolDays,
    /// What this week is, in a group with A and B weeks.
    #[serde(skip_serializing_if = "Option::is_none")]
    this_week: Option<AbWeek>,
    lessons: Vec<AgentLesson>,
    changes: Vec<AgentScheduleChange>,
    /// The day another schedule takes the place of this one; get_day has its
    /// lessons from then on.
    #[serde(skip_serializing_if = "Option::is_none")]
    next_schedule_starts: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentLesson {
    id: Uuid,
    /// Set when it takes place only in A or only in B weeks.
    #[serde(skip_serializing_if = "Option::is_none")]
    ab_week: Option<AbWeek>,
    /// 1 for Monday to 7 for Sunday.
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
    periods: Option<i32>,
    subject: Option<String>,
    room: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct AgentDays {
    days: Vec<AgentDay>,
    /// The holidays could not be looked up just now; a day may be one anyway.
    holidays_unknown: bool,
}

impl AgentDays {
    /// Adds each task to the day it is due, earliest first. An exam taken in
    /// turns is listed once, on the first of its days among these.
    pub(super) fn list_due(&mut self, mut tasks: Vec<AgentTask>) {
        tasks.sort_by_key(|task| task.due_date);
        for task in tasks {
            if let Some(day) = self
                .days
                .iter_mut()
                .find(|day| task.due_date <= day.date && day.date <= task.last_due_date())
                && !day.tasks_due.iter().any(|due| due.id == task.id)
            {
                day.tasks_due.push(task);
            }
        }
    }
}

/// The last of `day_count` days in a row, at least one.
pub(super) fn last_of(first: NaiveDate, day_count: u8) -> NaiveDate {
    first + Days::new(u64::from(day_count.max(1)) - 1)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentDay {
    date: NaiveDate,
    /// 1 for Monday to 7 for Sunday.
    weekday: u32,
    /// What its week is, in a group with A and B weeks.
    #[serde(skip_serializing_if = "Option::is_none")]
    ab_week: Option<AbWeek>,
    /// The holiday the day falls in; its lessons don't take place.
    holiday: Option<String>,
    /// The periods are shorter than usual, such as in a heat wave.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    short_day: bool,
    lessons: Vec<AgentDayLesson>,
    tasks_due: Vec<AgentTask>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentDayLesson {
    lesson_id: Uuid,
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
    kind: HolidayKind,
    /// The group added the day off itself, such as a study day.
    added_by_group: bool,
    first_day: NaiveDate,
    last_day: NaiveDate,
}

impl Tools<'_> {
    pub(super) async fn get_schedule(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let schedules = ScheduleService::from_state(self.state);
        let today = self.today(group.tenant_id).await?;
        let this_monday = monday_of(today);
        let weeks = weeks_between(
            this_monday,
            this_monday + Days::new(7 * (SCHEDULE_CHANGE_WEEKS - 1)),
        );
        let (schedule, subs, names) = tokio::try_join!(
            schedules.member_schedule(group.tenant_id, self.user_id()),
            schedules.get_subs(group.tenant_id, weeks),
            self.subject_names(),
        )?;

        let timetables = &schedule.timetables;
        let current = timetables.on(today);
        // A change for one course is not the member's when their lesson is
        // another course's, and one of a week without the lesson is nobody's.
        let changes = subs
            .into_iter()
            .filter(|sub| {
                schedule.lessons.iter().any(|lesson| {
                    lesson.id == sub.lesson_id
                        && sub
                            .course_id
                            .is_none_or(|changed| Some(changed) == lesson.course_id)
                        && takes_place_in_week(lesson, timetables, sub.week_start)
                })
            })
            .map(|sub| AgentScheduleChange {
                week_starting: sub.week_start,
                lesson_id: sub.lesson_id,
                cancelled: sub.cancelled,
                weekday: sub.day,
                period: sub.slot,
                periods: sub.duration,
                subject: sub.subject.as_deref().map(|s| names.subject(s)),
                room: sub.room,
            })
            .collect();
        Ok(AgentSchedule {
            this_week: timetables.ab_week_on(today),
            next_schedule_starts: timetables
                .last_day_of(current.id)
                .and_then(|last| last.succ_opt()),
            first_period_starts: current.config.start_time.clone(),
            period_minutes: current.config.lesson_duration_mins,
            periods_per_day: current.config.total_slots,
            school_weekdays: current.school_days.clone(),
            lessons: schedule
                .lessons
                .iter()
                .filter(|lesson| lesson.is_in_effect(today))
                .map(|lesson| {
                    let (starts, ends) =
                        lesson_times(&current.config, lesson.day, lesson.slot, lesson.duration);
                    AgentLesson {
                        id: lesson.id,
                        ab_week: lesson.ab_week,
                        weekday: lesson.day,
                        period: lesson.slot,
                        periods: lesson.duration,
                        starts,
                        ends,
                        subject: lesson.subject_name.as_deref().map(|s| names.subject(s)),
                        course: lesson.course_name.as_deref().map(|c| names.course(c)),
                        room: lesson.room.clone(),
                    }
                })
                .collect(),
            changes,
        })
    }

    pub(super) async fn get_day(&self, args: GetDayArgs) -> AppResult<AgentDays> {
        let group = self.group(args.group_id).await?;
        let day_count = args.days.unwrap_or(1);
        if !(1..=MAX_DAYS).contains(&day_count) {
            return Err(AppError::bad_request("days must be between 1 and 14."));
        }
        let first = match args.date {
            Some(date) => date,
            None => self.today(group.tenant_id).await?,
        };
        let last = last_of(first, day_count);
        let due_then = |archived| TaskFilter {
            archived,
            due_from: Some(first),
            due_until: Some(last),
            ..TaskFilter::default()
        };

        let (mut days, current, archived) = tokio::try_join!(
            self.days_of(group.tenant_id, first, day_count),
            self.tasks_of(group.tenant_id, due_then(false)),
            self.tasks_of(group.tenant_id, due_then(true)),
        )?;
        days.list_due(current.into_iter().chain(archived).collect());
        Ok(days)
    }

    /// The group's lessons and holidays on some days in a row, for tasks to
    /// be added to.
    pub(super) async fn days_of(
        &self,
        group_id: Uuid,
        first: NaiveDate,
        day_count: u8,
    ) -> AppResult<AgentDays> {
        let last = last_of(first, day_count);
        let schedules = ScheduleService::from_state(self.state);
        let (schedule, subs, names, locale) = tokio::try_join!(
            schedules.member_schedule(group_id, self.user_id()),
            schedules.get_subs(group_id, weeks_between(monday_of(first), monday_of(last))),
            self.subject_names(),
            self.locale(),
        )?;
        let (holidays, holidays_unknown) = match self.holidays_between(group_id, first, last).await
        {
            Ok(holidays) => (holidays, false),
            Err(error) => {
                tracing::warn!("Holidays not looked up for an assistant: {error}");
                (Vec::new(), true)
            }
        };

        let days = first
            .iter_days()
            .take(usize::from(day_count))
            .map(|date| {
                let holiday = holidays
                    .iter()
                    .find(|holiday| holiday.start_date <= date && date <= holiday.end_date)
                    .map(|holiday| holiday.name.in_locale(locale).to_owned());
                let times = schedule.timetables.times_on(date);
                let lessons = if holiday.is_some() {
                    Vec::new()
                } else {
                    lessons_on(date, &schedule.lessons, &schedule.timetables, &subs)
                        .into_iter()
                        .map(|lesson| day_lesson(&times, lesson, names))
                        .collect()
                };
                AgentDay {
                    date,
                    weekday: date.weekday().number_from_monday(),
                    ab_week: schedule.timetables.ab_week_on(date),
                    short_day: holiday.is_none() && schedule.timetables.is_short_day(date),
                    holiday,
                    lessons,
                    tasks_due: Vec::new(),
                }
            })
            .collect();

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
                name: holiday.name.in_locale(locale).to_owned(),
                kind: holiday.kind,
                added_by_group: holiday.added_by_group,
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

fn day_lesson(
    config: &ScheduleConfigDto,
    lesson: DayLesson<'_>,
    names: SubjectNames,
) -> AgentDayLesson {
    let (starts, ends) = lesson_times(config, lesson.weekday, lesson.period, lesson.periods);
    AgentDayLesson {
        lesson_id: lesson.lesson.id,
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
    let format = |time: NaiveTime| time.format("%H:%M").to_string();
    lesson_span(config, weekday, period, periods)
        .map(|(starts, ends)| (Some(format(starts)), Some(format(ends))))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn config() -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 8,
            lesson_duration_mins: 45,
            breaks: BTreeMap::from([(2, 20)]),
            day_breaks: BTreeMap::from([(5, BTreeMap::from([(1, 10)]))]),
            short_day: None,
        }
    }

    #[test]
    fn lesson_times_read_as_hours_and_minutes() {
        assert_eq!(
            lesson_times(&config(), 1, 3, 2),
            (Some("09:50".to_owned()), Some("11:20".to_owned()))
        );
        let unreadable = ScheduleConfigDto {
            start_time: "eight".to_owned(),
            ..config()
        };
        assert_eq!(lesson_times(&unreadable, 1, 1, 1), (None, None));
    }
}
