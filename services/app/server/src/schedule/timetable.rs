//! The group's timetables as they play out on a day: which one is in effect,
//! what a week's changes make of its lessons, and when each period starts and
//! ends.

use super::dto::{LessonDto, ScheduleSubsQuery, SubstitutionDto};
use crate::{
    common::school_week::{AbWeek, AbWeeks, SchoolDays, WeekStart},
    group::dto::ScheduleConfigDto,
};
use chrono::{Datelike, Days, NaiveDate, NaiveTime, TimeDelta};
use std::{borrow::Cow, collections::HashMap, ops::RangeInclusive};
use uuid::Uuid;

/// What a timetable can hold. Reading one off a picture keeps to the same, so
/// what comes of it can be saved.
pub const MAX_LESSONS: usize = 250;
pub const MAX_PERIODS: i32 = 15;
pub const LESSON_MINS: RangeInclusive<i32> = 10..=120;
pub const MAX_BREAK_MINS: i32 = 180;
pub const MAX_ROOM_CHARS: usize = 100;

pub fn monday_of(day: NaiveDate) -> NaiveDate {
    WeekStart::of(day).monday()
}

/// The weekday as lessons name theirs: 1 for Monday to 7 for Sunday.
pub fn weekday_of(day: NaiveDate) -> i32 {
    i32::try_from(day.weekday().number_from_monday()).unwrap_or(0)
}

/// The day of a week with a weekday, or its Monday for a number that is none.
pub fn day_in_week(monday: NaiveDate, weekday: i32) -> NaiveDate {
    monday + Days::new(u64::try_from(weekday.clamp(1, 7) - 1).unwrap_or(0))
}

/// The changes of the weeks from the one `first_day` is in to the one
/// `last_day` is in.
pub fn weeks_between(first_day: NaiveDate, last_day: NaiveDate) -> ScheduleSubsQuery {
    ScheduleSubsQuery {
        from: Some(WeekStart::of(first_day)),
        to: Some(WeekStart::of(last_day)),
    }
}

/// A day or run of days with the shorter times of their timetable, both ends
/// included.
#[derive(Debug, Clone, Copy)]
pub struct ShortDays {
    pub id: Uuid,
    pub first: NaiveDate,
    pub last: NaiveDate,
}

impl ShortDays {
    fn contains(self, date: NaiveDate) -> bool {
        self.first <= date && date <= self.last
    }
}

/// The times and school days of a timetable, and since when it is in effect.
#[derive(Debug, Clone)]
pub struct Timetable {
    pub id: Uuid,
    /// `None` for the group's first.
    pub starts_on: Option<NaiveDate>,
    pub config: ScheduleConfigDto,
    pub school_days: SchoolDays,
    pub has_ab_weeks: bool,
    /// The day its lessons were first entered.
    pub created_on: NaiveDate,
}

impl Timetable {
    fn has_started(&self, date: NaiveDate) -> bool {
        self.starts_on.is_none_or(|starts_on| starts_on <= date)
    }
}

/// All timetables of a group, one after the other: each is in effect from its
/// first day until the day before the next one's. There is always at least
/// one, and the first covers every day before the second starts.
#[derive(Debug, Clone)]
pub struct Timetables {
    in_order: Vec<Timetable>,
    /// Which weeks are A and B weeks; none where no timetable has had them.
    pub ab_weeks: Option<AbWeeks>,
    /// They count only under a timetable that has shorter times.
    pub short_days: Vec<ShortDays>,
}

impl Timetables {
    /// Every group is created with a timetable, so none at all is a bug; the
    /// group still gets a usable day.
    pub fn new(
        mut timetables: Vec<Timetable>,
        ab_weeks: Option<AbWeeks>,
        short_days: Vec<ShortDays>,
    ) -> Self {
        if timetables.is_empty() {
            tracing::error!("A group has no timetable");
            timetables.push(Timetable {
                id: Uuid::nil(),
                starts_on: None,
                config: ScheduleConfigDto::default(),
                school_days: SchoolDays::default(),
                has_ab_weeks: false,
                created_on: NaiveDate::default(),
            });
        }
        // `None` sorts first, as the group's first timetable does.
        timetables.sort_by_key(|timetable| timetable.starts_on);
        Self {
            in_order: timetables,
            ab_weeks,
            short_days,
        }
    }

    pub fn iter(&self) -> impl ExactSizeIterator<Item = &Timetable> {
        self.in_order.iter()
    }

    pub fn find(&self, id: Uuid) -> Option<&Timetable> {
        self.in_order.iter().find(|timetable| timetable.id == id)
    }

    /// The timetable in effect on a day.
    pub fn on(&self, date: NaiveDate) -> &Timetable {
        let started = self
            .in_order
            .partition_point(|timetable| timetable.has_started(date));
        &self.in_order[started.saturating_sub(1)]
    }

    /// The last day a timetable is in effect; `None` while none follows it.
    pub fn last_day_of(&self, id: Uuid) -> Option<NaiveDate> {
        let position = self
            .in_order
            .iter()
            .position(|timetable| timetable.id == id)?;
        self.in_order
            .get(position + 1)?
            .starts_on
            .and_then(|next| next.pred_opt())
    }

    /// When a day's periods start and end: at its timetable's times, or on a
    /// short day at its shorter ones.
    pub fn times_on(&self, date: NaiveDate) -> Cow<'_, ScheduleConfigDto> {
        let config = &self.on(date).config;
        match &config.short_day {
            Some(short) if self.is_short_day(date) => Cow::Owned(short.applied_to(config)),
            _ => Cow::Borrowed(config),
        }
    }

    pub fn is_short_day(&self, date: NaiveDate) -> bool {
        self.on(date).config.short_day.is_some()
            && self.short_days.iter().any(|days| days.contains(date))
    }

    /// Whether a day is in an A or a B week; `None` under a timetable without
    /// them.
    pub fn ab_week_on(&self, date: NaiveDate) -> Option<AbWeek> {
        self.ab_weeks
            .as_ref()
            .filter(|_| self.on(date).has_ab_weeks)
            .map(|ab_weeks| ab_weeks.week_of(monday_of(date)))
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

impl<'a> DayLesson<'a> {
    /// The name or built-in key of what is taught, as `SubjectNames` reads it;
    /// `None` for a lesson without a subject.
    pub fn stored_subject(&self) -> Option<&'a str> {
        if self.lesson.is_dalton && !self.subject_changed {
            Some("dalton")
        } else {
            self.subject
        }
    }

    /// When it starts and ends at the times of its day.
    pub fn span(&self, times: &ScheduleConfigDto) -> Option<(NaiveTime, NaiveTime)> {
        lesson_span(times, self.weekday, self.period, self.periods)
    }
}

/// Whether the week starting on `monday` has the lesson: its timetable is in
/// effect on the lesson's day, and a lesson of A or B weeks has its turn.
pub fn takes_place_in_week(lesson: &LessonDto, timetables: &Timetables, monday: NaiveDate) -> bool {
    let day = day_in_week(monday, lesson.day);
    lesson.is_in_effect(day)
        && match (lesson.ab_week, timetables.ab_week_on(day)) {
            (Some(own), Some(week)) => week == own,
            _ => true,
        }
}

/// The lessons that take place on `date`, with the changes of its week
/// applied as the app applies them: a lesson has at most one change a week,
/// the latest wins, and a change for one course leaves the others alone.
pub fn lessons_on<'a>(
    date: NaiveDate,
    lessons: &'a [LessonDto],
    timetables: &Timetables,
    subs: &'a [SubstitutionDto],
) -> Vec<DayLesson<'a>> {
    let monday = monday_of(date);
    let weekday = weekday_of(date);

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
        .filter(|lesson| takes_place_in_week(lesson, timetables, monday))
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
pub mod tests {
    use super::*;
    use crate::{common::school_week::AbWeekStart, group::dto::ShortDayTimesDto};
    use chrono::{DateTime, Utc};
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

    pub fn timetable(id: u128, starts_on: Option<&str>) -> Timetable {
        Timetable {
            id: Uuid::from_u128(id),
            starts_on: starts_on.map(date),
            config: config(),
            school_days: SchoolDays::default(),
            has_ab_weeks: false,
            created_on: date("2026-08-31"),
        }
    }

    /// The only timetable of a group.
    pub fn one_timetable() -> Timetables {
        Timetables::new(vec![timetable(1, None)], None, Vec::new())
    }

    pub fn lesson(id: u128, day: i32, slot: i32, course: Option<u128>) -> LessonDto {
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
            valid_from: None,
            valid_until: None,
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

    pub fn date(text: &str) -> NaiveDate {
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

        let day = lessons_on(monday, &lessons, &one_timetable(), &[]);
        assert_eq!(
            day.iter().map(|l| l.lesson.id).collect::<Vec<_>>(),
            [Uuid::from_u128(2), Uuid::from_u128(1)]
        );
        assert!(lessons_on(date("2026-11-29"), &lessons, &one_timetable(), &[]).is_empty());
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
        let with_ab_weeks = |has_ab_weeks| {
            let timetable = Timetable {
                has_ab_weeks,
                ..timetable(1, None)
            };
            Timetables::new(vec![timetable], Some(ab_weeks.clone()), Vec::new())
        };
        // Its change counts only in a week that has the lesson.
        let mut cancelled = change(3, a_week, 10);
        cancelled.cancelled = true;
        let subs = [cancelled];
        let ids = |monday, has_ab_weeks| -> Vec<u128> {
            lessons_on(monday, &lessons, &with_ab_weeks(has_ab_weeks), &subs)
                .iter()
                .map(|day_lesson| day_lesson.lesson.id.as_u128())
                .collect()
        };

        assert_eq!(ids(a_week, true), [1, 2]);
        assert_eq!(ids(b_week, true), [1, 3]);
        assert_eq!(ids(b_week, false), [1, 2, 3]);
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
        let day = lessons_on(monday, &lessons, &one_timetable(), &subs);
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

        assert!(lessons_on(monday, &lessons, &one_timetable(), &subs).is_empty());
        let wednesday = lessons_on(date("2026-11-25"), &lessons, &one_timetable(), &subs);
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
        let day = lessons_on(monday, &lessons, &one_timetable(), &subs);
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

        let day = lessons_on(monday, &lessons, &one_timetable(), &subs);
        assert!(day[0].subject_changed);
        assert_eq!(day[0].subject, Some("physics"));
        let next_week = lessons_on(date("2026-11-30"), &lessons, &one_timetable(), &subs);
        assert!(!next_week[0].subject_changed);
        assert_eq!(next_week[0].subject, Some("math"));
    }

    /// A second timetable from Thursday, 5 November 2026 on.
    fn two_timetables() -> Timetables {
        Timetables::new(
            vec![timetable(2, Some("2026-11-05")), timetable(1, None)],
            None,
            Vec::new(),
        )
    }

    #[test]
    fn a_timetable_is_in_effect_until_the_next_one_starts() {
        let timetables = two_timetables();
        let on = |day| timetables.on(date(day)).id.as_u128();

        assert_eq!(on("2020-01-01"), 1);
        assert_eq!(on("2026-11-04"), 1);
        assert_eq!(on("2026-11-05"), 2);
        assert_eq!(on("2030-01-01"), 2);
        assert_eq!(
            timetables.last_day_of(Uuid::from_u128(1)),
            Some(date("2026-11-04"))
        );
        assert_eq!(timetables.last_day_of(Uuid::from_u128(2)), None);
    }

    #[test]
    fn a_week_can_have_lessons_of_two_timetables() {
        let until_wednesday = LessonDto {
            valid_until: Some(date("2026-11-04")),
            ..lesson(1, 1, 1, None)
        };
        let from_thursday = LessonDto {
            valid_from: Some(date("2026-11-05")),
            ..lesson(2, 4, 1, None)
        };
        // Both timetables have a lesson on the days of the other as well.
        let old_thursday = LessonDto {
            valid_until: until_wednesday.valid_until,
            ..lesson(3, 4, 2, None)
        };
        let new_monday = LessonDto {
            valid_from: from_thursday.valid_from,
            ..lesson(4, 1, 2, None)
        };
        let lessons = [until_wednesday, from_thursday, old_thursday, new_monday];
        let timetables = two_timetables();
        let ids = |day| -> Vec<u128> {
            lessons_on(date(day), &lessons, &timetables, &[])
                .iter()
                .map(|day_lesson| day_lesson.lesson.id.as_u128())
                .collect()
        };

        assert_eq!(ids("2026-11-02"), [1]);
        assert_eq!(ids("2026-11-05"), [2]);
        assert_eq!(ids("2026-11-09"), [4]);
        assert_eq!(ids("2026-10-29"), [3]);
    }

    #[test]
    fn a_lesson_moved_across_the_change_of_timetables_keeps_its_change() {
        let monday = date("2026-11-02");
        let lessons = [LessonDto {
            valid_until: Some(date("2026-11-04")),
            ..lesson(1, 1, 1, None)
        }];
        let mut moved = change(1, monday, 10);
        moved.day = Some(5);
        let subs = [moved];

        let friday = lessons_on(date("2026-11-06"), &lessons, &two_timetables(), &subs);
        assert_eq!(friday.len(), 1);
    }

    #[test]
    fn a_short_day_has_its_timetables_shorter_times() {
        let with_short_day = Timetable {
            config: ScheduleConfigDto {
                short_day: Some(ShortDayTimesDto {
                    start_time: "08:30".to_owned(),
                    lesson_duration_mins: 30,
                    breaks: BTreeMap::from([(2, 10)]),
                }),
                ..config()
            },
            ..timetable(1, None)
        };
        let short_days = vec![ShortDays {
            id: Uuid::from_u128(1),
            first: date("2026-11-03"),
            last: date("2026-11-06"),
        }];
        let timetables = Timetables::new(
            vec![with_short_day, timetable(2, Some("2026-11-05"))],
            None,
            short_days,
        );
        let third_period = |day| {
            let day = date(day);
            lesson_span(&timetables.times_on(day), weekday_of(day), 3, 1)
        };

        assert_eq!(
            third_period("2026-11-03"),
            Some((time("09:40"), time("10:10")))
        );
        assert_eq!(
            third_period("2026-11-02"),
            Some((time("09:50"), time("10:35")))
        );
        // Friday's own breaks do not count on a short day either, but the
        // second timetable has no short days.
        assert!(!timetables.is_short_day(date("2026-11-06")));
        assert_eq!(
            third_period("2026-11-06").map(|(starts, _)| starts),
            Some(time("09:40"))
        );
    }
}
