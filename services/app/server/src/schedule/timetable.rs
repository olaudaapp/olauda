//! The timetable as it plays out on a day: a week's changes applied to its
//! lessons, and when each period starts and ends.

use super::dto::{LessonDto, ScheduleSubsQuery, SubstitutionDto};
use crate::{
    common::school_week::{AbWeeks, WeekStart},
    group::dto::ScheduleConfigDto,
};
use chrono::{Datelike, Days, NaiveDate, NaiveTime, TimeDelta};
use std::collections::HashMap;
use uuid::Uuid;

pub fn monday_of(day: NaiveDate) -> NaiveDate {
    day - Days::new(u64::from(day.weekday().num_days_from_monday()))
}

/// The changes of the weeks from the one starting on `first_monday` to the
/// one starting on `last_monday`.
pub fn weeks_between(first_monday: NaiveDate, last_monday: NaiveDate) -> ScheduleSubsQuery {
    ScheduleSubsQuery {
        from: WeekStart::try_from(first_monday).ok(),
        to: WeekStart::try_from(last_monday).ok(),
    }
}

/// A lesson as one week's change turns it out.
#[derive(Debug, Clone)]
pub struct DayLesson<'a> {
    pub lesson: &'a LessonDto,
    pub weekday: i32,
    pub period: i32,
    pub periods: i32,
    pub subject: Option<&'a str>,
    pub room: Option<&'a str>,
    pub changed: bool,
    /// The change gave the lesson over to another subject.
    pub subject_changed: bool,
    pub cancelled: bool,
}

/// Whether the week starting on `monday` has the lesson, which one of A or B
/// weeks has only every other time.
pub fn takes_place_in_week(
    lesson: &LessonDto,
    ab_weeks: Option<&AbWeeks>,
    monday: NaiveDate,
) -> bool {
    match (lesson.ab_week, ab_weeks) {
        (Some(own), Some(ab_weeks)) => ab_weeks.week_of(monday) == own,
        _ => true,
    }
}

/// The lessons that take place on `date`, with the changes of its week
/// applied as the app applies them: a lesson has at most one change a week,
/// the latest wins, and a change for one course leaves the others alone.
pub fn lessons_on<'a>(
    date: NaiveDate,
    lessons: &'a [LessonDto],
    ab_weeks: Option<&AbWeeks>,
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
        .filter(|lesson| takes_place_in_week(lesson, ab_weeks, monday))
        .map(|lesson| {
            let sub = latest
                .get(&lesson.id)
                .filter(|sub| sub.course_id.is_none_or(|id| Some(id) == lesson.course_id));
            let changed_subject = sub
                .and_then(|sub| sub.subject.as_deref())
                .filter(|subject| !subject.is_empty());
            let room = sub
                .and_then(|sub| sub.room.as_deref())
                .filter(|room| !room.is_empty())
                .or(lesson.room.as_deref());
            DayLesson {
                lesson,
                weekday: sub.and_then(|sub| sub.day).unwrap_or(lesson.day),
                period: sub.and_then(|sub| sub.slot).unwrap_or(lesson.slot),
                periods: sub.and_then(|sub| sub.duration).unwrap_or(lesson.duration),
                subject: changed_subject.or(lesson.subject_name.as_deref()),
                room,
                changed: sub.is_some(),
                subject_changed: changed_subject.is_some(),
                cancelled: sub.is_some_and(|sub| sub.cancelled),
            }
        })
        .filter(|lesson| lesson.weekday == weekday)
        .collect();
    day.sort_by_key(|lesson| lesson.period);
    day
}

/// When a lesson starts and ends, after every period and break before it on
/// its weekday; unknown for a start time that cannot be read.
pub fn lesson_span(
    config: &ScheduleConfigDto,
    weekday: i32,
    period: i32,
    periods: i32,
) -> Option<(NaiveTime, NaiveTime)> {
    let last = period + periods.max(1) - 1;
    let starts = period_start(config, weekday, period)?;
    let ends = period_start(config, weekday, last)?
        + TimeDelta::minutes(i64::from(config.lesson_duration_mins));
    Some((starts, ends))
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
    use crate::common::school_week::{AbWeek, AbWeekStart};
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
            ab_week: None,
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

    fn time(text: &str) -> NaiveTime {
        NaiveTime::parse_from_str(text, "%H:%M").unwrap()
    }

    #[test]
    fn periods_start_after_the_periods_and_breaks_before_them() {
        assert_eq!(
            lesson_span(&config(), 1, 1, 1),
            Some((time("08:00"), time("08:45")))
        );
        // 2 × 45 minutes and the 20 minute break after period 2.
        assert_eq!(
            lesson_span(&config(), 1, 3, 2),
            Some((time("09:50"), time("11:20")))
        );
        // Friday has breaks of its own.
        assert_eq!(
            lesson_span(&config(), 5, 3, 1).map(|(starts, _)| starts),
            Some(time("09:40"))
        );
    }

    #[test]
    fn an_unreadable_start_time_leaves_the_times_unknown() {
        let config = ScheduleConfigDto {
            start_time: "eight".to_owned(),
            ..config()
        };
        assert_eq!(lesson_span(&config, 1, 1, 1), None);
    }

    #[test]
    fn a_day_has_its_weekdays_lessons_in_period_order() {
        let lessons = [
            lesson(1, 1, 3, None),
            lesson(2, 1, 1, None),
            lesson(3, 2, 1, None),
        ];
        let monday = date("2026-11-23");

        let day = lessons_on(monday, &lessons, None, &[]);
        assert_eq!(
            day.iter().map(|l| l.lesson.id).collect::<Vec<_>>(),
            [Uuid::from_u128(2), Uuid::from_u128(1)]
        );
        assert!(lessons_on(date("2026-11-29"), &lessons, None, &[]).is_empty());
    }

    #[test]
    fn a_week_has_only_the_lessons_of_its_a_or_b_week() {
        let only_in = |id, slot, week| LessonDto {
            ab_week: Some(week),
            ..lesson(id, 1, slot, None)
        };
        let lessons = [
            lesson(1, 1, 1, None),
            only_in(2, 2, AbWeek::A),
            only_in(3, 2, AbWeek::B),
        ];
        let (a_week, b_week) = (date("2026-11-23"), date("2026-11-30"));
        let ab_weeks = AbWeeks::try_from(vec![AbWeekStart {
            from: WeekStart::try_from(a_week).unwrap(),
            week: AbWeek::A,
        }])
        .unwrap();
        // Its change counts only in a week that has the lesson.
        let mut cancelled = change(3, a_week, 10);
        cancelled.cancelled = true;
        let subs = [cancelled];
        let ids = |monday, ab_weeks| -> Vec<u128> {
            lessons_on(monday, &lessons, ab_weeks, &subs)
                .iter()
                .map(|day_lesson| day_lesson.lesson.id.as_u128())
                .collect()
        };

        assert_eq!(ids(a_week, Some(&ab_weeks)), [1, 2]);
        assert_eq!(ids(b_week, Some(&ab_weeks)), [1, 3]);
        assert_eq!(ids(b_week, None), [1, 2, 3]);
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
        let day = lessons_on(monday, &lessons, None, &subs);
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

        assert!(lessons_on(monday, &lessons, None, &subs).is_empty());
        let wednesday = lessons_on(date("2026-11-25"), &lessons, None, &subs);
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
        let day = lessons_on(monday, &lessons, None, &subs);
        assert!(!day[0].cancelled && !day[0].changed);
    }

    #[test]
    fn a_lesson_given_to_another_subject_says_so() {
        let lessons = [lesson(1, 1, 1, None)];
        let monday = date("2026-11-23");
        let mut given_away = change(1, monday, 10);
        given_away.subject = Some("physics".to_owned());
        let mut room_only = change(1, date("2026-11-30"), 10);
        room_only.room = Some("B2".to_owned());
        let subs = [given_away, room_only];

        let day = lessons_on(monday, &lessons, None, &subs);
        assert!(day[0].subject_changed);
        assert_eq!(day[0].subject, Some("physics"));
        let next_week = lessons_on(date("2026-11-30"), &lessons, None, &subs);
        assert!(!next_week[0].subject_changed);
        assert_eq!(next_week[0].subject, Some("math"));
    }
}
