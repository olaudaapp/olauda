//! What each widget shows and from when on. The device moves from one entry to
//! the next by itself, so a timeline also carries it through days offline.

use super::texts::Texts;
use crate::{
    agents::subject_names::SubjectNames,
    common::open_holidays::HolidayKind,
    holidays::dto::HolidayDto,
    items::{
        category::{ItemCategory, ItemType},
        dto::ItemDto,
    },
    schedule::{
        dto::{LessonDto, SubstitutionDto},
        timetable::{Timetables, lesson_span, lessons_on, monday_of, weekday_of},
    },
};
use chrono::{Days, NaiveDate, NaiveDateTime, NaiveTime};
use serde::Serialize;
use std::collections::BTreeSet;
use utoipa::ToSchema;
use uuid::Uuid;

/// The weeks of lessons the schedule widget knows, this one included.
pub const SCHEDULE_WEEKS: u64 = 2;
const TASK_DAYS: u64 = 7;
/// Long enough for a whole summer break.
const HOLIDAY_DAYS: u64 = 120;
const MAX_ROWS: usize = 5;
/// An exam this close is worth a line of its own.
const EXAM_NOTE_DAYS: i64 = 7;
/// Holidays further away than this are nothing to look forward to yet.
const HOLIDAYS_NOTE_DAYS: i64 = 30;
/// From this many days on, days off the group added are holidays.
const ADDED_HOLIDAYS_MIN_DAYS: i64 = 5;
/// No break is longer, so no search for school has to look further.
const LONGEST_BREAK_DAYS: usize = 366;

/// The installed apps read this, older versions included, so a field may be
/// added but never changed. An absent one is left out, never `null`.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WidgetTimeline {
    pub time_zone: String,
    pub entries: Vec<WidgetEntry>,
}

#[derive(Debug, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WidgetEntry {
    /// The group's wall-clock time, `YYYY-MM-DDTHH:MM`. The device shows the
    /// entry in the group's zone, even while travelling.
    pub at: String,
    /// The page of the app a tap opens.
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heading: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rows: Option<Vec<WidgetRow>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub days: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    /// School holidays, which say more than the lessons after them.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub holidays: Option<WidgetHolidays>,
    /// What is worth knowing ahead, such as an exam tomorrow.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<WidgetNote>,
    /// Nothing is known from here on.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub expired: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WidgetRow {
    pub title: String,
    pub detail: String,
    pub label: String,
    /// A lesson's start alone, where its whole time leaves no room for the
    /// subject.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start: Option<String>,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active: Option<bool>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WidgetHolidays {
    pub title: String,
    pub detail: String,
    /// The countdown to the first day back, for sizes with room for a large one.
    pub days: i64,
    pub back: String,
    pub date: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct WidgetNote {
    pub text: String,
    pub path: String,
}

/// A task with its day at the group's school.
pub struct Task {
    pub item: ItemDto,
    pub due_on: NaiveDate,
}

#[derive(Debug, Clone)]
pub struct Exam {
    pub id: Uuid,
    pub subject: String,
    pub on: NaiveDate,
}

impl Task {
    /// The task as an exam worth a note, as home picks them (`isExamOfMember`
    /// in the app's `modules/home/utils/exams.ts`).
    pub fn as_exam(&self) -> Option<Exam> {
        let item = &self.item;
        let is_exam_of_member = item.category == ItemCategory::Exam
            && item.r#type != Some(ItemType::Presentation)
            && item.takes_course
            && item.subject_id.is_some()
            && item.individual_dates.is_none();
        is_exam_of_member.then(|| Exam {
            id: item.id,
            subject: item.subject_name.clone(),
            on: self.due_on,
        })
    }

    fn last_day(&self) -> NaiveDate {
        self.item
            .individual_dates
            .map_or(self.due_on, |dates| dates.latest_date)
    }
}

fn at(moment: NaiveDateTime) -> String {
    moment.format("%Y-%m-%dT%H:%M").to_string()
}

fn midnight(day: NaiveDate) -> NaiveDateTime {
    day.and_time(NaiveTime::MIN)
}

fn days_between(from: NaiveDate, to: NaiveDate) -> i64 {
    (to - from).num_days()
}

/// The app's pages, by the paths in its router
/// (`services/app/client/src/router/index.ts`).
fn schedule_path(group_id: Uuid, day: Option<NaiveDate>) -> String {
    let page = format!("/groups/{group_id}/schedule");
    day.map_or_else(|| page.clone(), |day| format!("{page}?date={day}"))
}

fn lesson_path(group_id: Uuid, day: NaiveDate, lesson_id: Uuid) -> String {
    format!("/groups/{group_id}/schedule/{day}/{lesson_id}")
}

fn task_path(group_id: Uuid, task_id: Uuid) -> String {
    format!("/groups/{group_id}/tasks/{task_id}")
}

fn region_path(group_id: Uuid) -> String {
    format!("/groups/{group_id}/settings/general/region")
}

/// A lesson on its day, as the widget lists it.
struct LessonEvent {
    starts: NaiveDateTime,
    ends: NaiveDateTime,
    row: WidgetRow,
}

/// When the group has school.
pub struct School {
    pub group_id: Uuid,
    pub time_zone: String,
    pub today: NaiveDate,
    pub timetables: Timetables,
    pub holidays: Vec<HolidayDto>,
}

impl School {
    fn is_school_day(&self, day: NaiveDate) -> bool {
        self.timetables
            .on(day)
            .school_days
            .contains(weekday_of(day))
    }

    /// The holiday a day falls on, as the app picks it (`holidayOn`): one the
    /// group added goes first, then school holidays.
    fn holiday_on(&self, day: NaiveDate) -> Option<&HolidayDto> {
        self.holidays
            .iter()
            .filter(|holiday| holiday.start_date <= day && day <= holiday.end_date)
            .min_by_key(|holiday| (!holiday.added_by_group, holiday.kind != HolidayKind::School))
    }

    /// What a school calls its holidays (`isSchoolHolidays` in the app), unlike
    /// a study day the group added, whose kind is `School` as well.
    fn school_holidays(&self) -> impl Iterator<Item = &HolidayDto> {
        self.holidays.iter().filter(|holiday| {
            holiday.kind == HolidayKind::School
                && (!holiday.added_by_group
                    || days_between(holiday.start_date, holiday.end_date) + 1
                        >= ADDED_HOLIDAYS_MIN_DAYS)
        })
    }

    /// When school resumes after a day. A public holiday or a second break can
    /// extend the weekend.
    fn first_day_back(&self, end: NaiveDate) -> NaiveDate {
        let mut day = end + Days::new(1);
        for _ in 0..LONGEST_BREAK_DAYS {
            if let Some(holiday) = self.holiday_on(day) {
                day = holiday.end_date + Days::new(1);
            } else if self.is_school_day(day) {
                break;
            } else {
                day = day + Days::new(1);
            }
        }
        day
    }

    fn timeline(self, entries: Vec<WidgetEntry>) -> WidgetTimeline {
        WidgetTimeline {
            time_zone: self.time_zone,
            entries,
        }
    }

    pub fn holiday_timeline(self, texts: Texts, has_region: bool) -> WidgetTimeline {
        let mut school: Vec<&HolidayDto> = self.school_holidays().collect();
        school.sort_by_key(|holiday| holiday.start_date);
        // A group without a region can still have added holidays of its own.
        if !has_region && school.is_empty() {
            let missing = WidgetEntry {
                at: at(midnight(self.today)),
                heading: Some(texts.no_region().to_owned()),
                path: region_path(self.group_id),
                ..WidgetEntry::default()
            };
            return self.timeline(vec![missing]);
        }

        let targets: Vec<(NaiveDate, &str)> = school
            .into_iter()
            .flat_map(|holiday| {
                [
                    (holiday.start_date, holiday.name.in_locale(texts.locale)),
                    (
                        self.first_day_back(holiday.end_date),
                        texts.back_to_school(),
                    ),
                ]
            })
            .collect();
        let mut entries = Vec::new();
        for day in self
            .today
            .iter_days()
            .take(usize::try_from(HOLIDAY_DAYS).unwrap_or(usize::MAX))
        {
            let Some((date, name)) = targets.iter().find(|(date, _)| *date > day) else {
                entries.push(WidgetEntry {
                    at: at(midnight(day)),
                    path: schedule_path(self.group_id, None),
                    ..WidgetEntry::default()
                });
                return self.timeline(entries);
            };
            entries.push(WidgetEntry {
                at: at(midnight(day)),
                path: schedule_path(self.group_id, Some(*date)),
                heading: Some((*name).to_owned()),
                detail: Some(texts.locale.short_date_with_weekday(*date)),
                days: Some(days_between(day, *date)),
                ..WidgetEntry::default()
            });
        }
        entries.push(self.nothing_known_from(self.today + Days::new(HOLIDAY_DAYS)));
        self.timeline(entries)
    }

    fn nothing_known_from(&self, day: NaiveDate) -> WidgetEntry {
        WidgetEntry {
            at: at(midnight(day)),
            path: schedule_path(self.group_id, None),
            expired: true,
            ..WidgetEntry::default()
        }
    }

    /// The holidays there is no more school before, from the end of the last
    /// school day on.
    fn holidays_ahead(&self, texts: Texts, day: NaiveDate) -> Option<WidgetHolidays> {
        let back = self.first_day_back(day);
        let current = self.school_holidays().find(|holiday| {
            holiday.start_date < back
                // The weekend after them still belongs to them.
                && self.first_day_back(holiday.end_date) == back
        })?;
        let days = days_between(day, back);
        Some(WidgetHolidays {
            title: current.name.in_locale(texts.locale).to_owned(),
            detail: texts.school_starts_in(days),
            days,
            back: texts.back_to_school().to_owned(),
            date: texts.locale.short_date_with_weekday(back),
        })
    }

    fn exam_note(
        &self,
        texts: Texts,
        day: NaiveDate,
        exams: &[Exam],
        has_lessons_left: bool,
    ) -> Option<WidgetNote> {
        // Without lessons left, an exam of the day is over.
        let soonest = i64::from(!has_lessons_left);
        let (days, exam) = exams
            .iter()
            .map(|exam| (days_between(day, exam.on), exam))
            .filter(|(days, _)| (soonest..=EXAM_NOTE_DAYS).contains(days))
            .min_by_key(|(days, _)| *days)?;
        let subject = SubjectNames::new(texts.locale).subject(&exam.subject);
        Some(WidgetNote {
            text: texts.exam_starts_in(days, &subject),
            path: task_path(self.group_id, exam.id),
        })
    }

    fn holiday_note(&self, texts: Texts, day: NaiveDate) -> Option<WidgetNote> {
        if let Some(holiday) = self.holiday_on(day)
            && self.is_school_day(day)
        {
            return Some(WidgetNote {
                text: holiday.name.in_locale(texts.locale).to_owned(),
                path: schedule_path(self.group_id, Some(day)),
            });
        }
        let next = self
            .school_holidays()
            .map(|holiday| holiday.start_date)
            .filter(|start| *start > day)
            .min()?;
        let days = days_between(day, next);
        (days <= HOLIDAYS_NOTE_DAYS).then(|| WidgetNote {
            text: texts.holidays_start_in(days),
            path: schedule_path(self.group_id, Some(next)),
        })
    }

    /// The lessons that take place from today until `until`, in order.
    fn events(
        &self,
        texts: Texts,
        until: NaiveDate,
        lessons: &[LessonDto],
        changes: &[SubstitutionDto],
    ) -> Vec<LessonEvent> {
        let names = SubjectNames::new(texts.locale);
        let mut events: Vec<LessonEvent> = self
            .today
            .iter_days()
            .take_while(|day| *day < until)
            .filter(|day| self.is_school_day(*day) && self.holiday_on(*day).is_none())
            .flat_map(|day| {
                let times = self.timetables.times_on(day);
                lessons_on(day, lessons, &self.timetables, changes)
                    .into_iter()
                    .filter(|lesson| !lesson.cancelled)
                    .filter_map(move |lesson| {
                        let (starts, ends) =
                            lesson_span(&times, lesson.weekday, lesson.period, lesson.periods)?;
                        Some(LessonEvent {
                            starts: day.and_time(starts),
                            ends: day.and_time(ends),
                            row: WidgetRow {
                                title: lesson
                                    .stored_subject()
                                    .map(|stored| names.subject(stored))
                                    .unwrap_or_default(),
                                detail: lesson.room.unwrap_or_default().to_owned(),
                                label: texts.time_range(starts, ends),
                                start: Some(texts.time(starts)),
                                path: lesson_path(self.group_id, day, lesson.lesson.id),
                                active: Some(false),
                            },
                        })
                    })
            })
            .collect();
        events.sort_by_key(|event| event.starts);
        events
    }

    pub fn schedule_timeline(
        self,
        texts: Texts,
        lessons: &[LessonDto],
        changes: &[SubstitutionDto],
        exams: &[Exam],
    ) -> WidgetTimeline {
        let until = monday_of(self.today) + Days::new(7 * SCHEDULE_WEEKS);
        let events = self.events(texts, until, lessons, changes);
        let moments: BTreeSet<NaiveDateTime> = self
            .today
            .iter_days()
            .take_while(|day| *day < until)
            .map(midnight)
            .chain(events.iter().flat_map(|event| [event.starts, event.ends]))
            .collect();

        let mut entries: Vec<WidgetEntry> = moments
            .into_iter()
            .map(|moment| self.schedule_entry(texts, moment, &events, exams))
            .collect();
        // Holidays outlast the weeks known here, and nobody opens the app
        // during them.
        let mut end = until;
        for _ in 0..HOLIDAY_DAYS {
            let Some(holidays) = self.holidays_ahead(texts, end) else {
                break;
            };
            entries.push(WidgetEntry {
                at: at(midnight(end)),
                path: schedule_path(self.group_id, None),
                holidays: Some(holidays),
                ..WidgetEntry::default()
            });
            end = end + Days::new(1);
        }
        entries.push(self.nothing_known_from(end));
        self.timeline(entries)
    }

    /// A school day stays together. The moment its final lesson ends, the next
    /// one shows.
    fn schedule_entry(
        &self,
        texts: Texts,
        moment: NaiveDateTime,
        events: &[LessonEvent],
        exams: &[Exam],
    ) -> WidgetEntry {
        let today = moment.date();
        let remaining = || events.iter().filter(|event| event.ends > moment);
        let day = remaining().next().map(|event| event.starts.date());
        let is_soon = day.is_some_and(|day| days_between(today, day) <= 1);
        let ahead = if is_soon {
            None
        } else {
            self.holidays_ahead(texts, today)
        };
        let note = self
            .exam_note(texts, today, exams, day == Some(today))
            .or_else(|| {
                // The holidays' own line says how long they last.
                ahead
                    .is_none()
                    .then(|| self.holiday_note(texts, today))
                    .flatten()
            });

        let entry = WidgetEntry {
            at: at(moment),
            note,
            ..WidgetEntry::default()
        };
        // Lessons that are days away say nothing during the holidays.
        if ahead.is_some() {
            return WidgetEntry {
                path: schedule_path(self.group_id, None),
                holidays: ahead,
                ..entry
            };
        }
        WidgetEntry {
            path: schedule_path(self.group_id, day),
            heading: day.map(|day| texts.day(day, today)),
            rows: day.map(|day| {
                remaining()
                    .filter(|event| event.starts.date() == day)
                    .take(MAX_ROWS)
                    .map(|event| WidgetRow {
                        active: Some(event.starts <= moment),
                        ..event.row.clone()
                    })
                    .collect()
            }),
            ..entry
        }
    }
}

/// Upcoming work stays visible through its due day, including an exam's last
/// possible day.
pub fn task_timeline(
    texts: Texts,
    group_id: Uuid,
    time_zone: String,
    today: NaiveDate,
    mut tasks: Vec<Task>,
) -> WidgetTimeline {
    let list = format!("/groups/{group_id}/tasks");
    let names = SubjectNames::new(texts.locale);
    tasks.sort_by_key(|task| task.due_on);

    let until = today + Days::new(TASK_DAYS);
    let mut entries: Vec<WidgetEntry> = today
        .iter_days()
        .take_while(|day| *day < until)
        .map(|day| WidgetEntry {
            at: at(midnight(day)),
            path: list.clone(),
            rows: Some(
                tasks
                    .iter()
                    .filter(|task| task.last_day() >= day)
                    .take(MAX_ROWS)
                    .map(|task| WidgetRow {
                        title: task.item.title.clone(),
                        detail: names.subject(&task.item.subject_name),
                        label: if task.last_day() > task.due_on {
                            texts.locale.short_date_range(task.due_on, task.last_day())
                        } else {
                            texts.day(task.due_on, day)
                        },
                        start: None,
                        path: task_path(group_id, task.item.id),
                        active: None,
                    })
                    .collect(),
            ),
            ..WidgetEntry::default()
        })
        .collect();
    entries.push(WidgetEntry {
        at: at(midnight(until)),
        path: list,
        expired: true,
        ..WidgetEntry::default()
    });
    WidgetTimeline { time_zone, entries }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        common::{
            locale::Locale,
            school_week::{AbWeek, AbWeekStart, AbWeeks, SchoolDays, WeekStart},
        },
        holidays::dto::LocalizedNameDto,
        items::timing::IndividualDatesDto,
        schedule::timetable::{
            Timetable,
            tests::{date, lesson, timetable},
        },
        widgets::texts::Clock,
    };
    use chrono::{DateTime, Utc};

    const GROUP: Uuid = Uuid::nil();
    const ENGLISH: Texts = Texts {
        locale: Locale::En,
        clock: Clock::Hours12,
    };

    fn days_off(kind: HolidayKind, first: &str, last: &str, added_by_group: bool) -> HolidayDto {
        HolidayDto {
            kind,
            start_date: date(first),
            end_date: date(last),
            name: LocalizedNameDto::untranslated("Spring Break"),
            added_by_group,
        }
    }

    fn break_of(first: &str, last: &str) -> HolidayDto {
        days_off(HolidayKind::School, first, last, false)
    }

    /// A week from the Monday after `2026-03-27`.
    fn spring_break() -> HolidayDto {
        break_of("2026-03-30", "2026-04-03")
    }

    fn school(today: &str, holidays: Vec<HolidayDto>) -> School {
        with_school_days(today, holidays, &[1, 2, 3, 4, 5])
    }

    fn with_school_days(today: &str, holidays: Vec<HolidayDto>, days: &[i32]) -> School {
        let timetable = Timetable {
            school_days: SchoolDays::try_from(days.to_vec()).unwrap(),
            ..timetable(1, None)
        };
        School {
            group_id: GROUP,
            time_zone: "Europe/Berlin".to_owned(),
            today: date(today),
            timetables: Timetables::new(vec![timetable], None, Vec::new()),
            holidays,
        }
    }

    fn change(lesson: u128, week: &str) -> SubstitutionDto {
        SubstitutionDto {
            id: Uuid::new_v4(),
            lesson_id: Uuid::from_u128(lesson),
            course_id: None,
            week_start: date(week),
            day: None,
            slot: None,
            duration: None,
            subject: None,
            room: None,
            cancelled: false,
            created_at: DateTime::<Utc>::from_timestamp(0, 0).unwrap(),
        }
    }

    fn exam(id: u128, on: &str) -> Exam {
        Exam {
            id: Uuid::from_u128(id),
            subject: "biology".to_owned(),
            on: date(on),
        }
    }

    /// What shows at a time.
    fn shown<'a>(timeline: &'a WidgetTimeline, time: &str) -> &'a WidgetEntry {
        timeline
            .entries
            .iter()
            .rfind(|entry| entry.at.as_str() <= time)
            .unwrap()
    }

    fn titles(entry: &WidgetEntry) -> Vec<&str> {
        entry
            .rows
            .iter()
            .flatten()
            .map(|row| row.title.as_str())
            .collect()
    }

    #[test]
    fn a_missing_region_links_to_its_setting() {
        let timeline = school("2026-03-27", vec![]).holiday_timeline(ENGLISH, false);
        let entry = &timeline.entries[0];
        assert_eq!(entry.heading.as_deref(), Some("No Region Set"));
        assert!(entry.path.ends_with("/settings/general/region"));
        assert_eq!(entry.days, None);
    }

    #[test]
    fn holidays_the_group_added_count_without_a_region_but_a_day_off_does_not() {
        let added = |first, last| days_off(HolidayKind::School, first, last, true);
        let day_off = || added("2026-03-28", "2026-03-28");

        let both = vec![day_off(), added("2026-03-30", "2026-04-03")];
        let timeline = school("2026-03-27", both).holiday_timeline(ENGLISH, false);
        assert_eq!(timeline.entries[0].days, Some(3));

        let timeline = school("2026-03-27", vec![day_off()]).holiday_timeline(ENGLISH, false);
        assert!(timeline.entries[0].path.ends_with("/region"));
    }

    #[test]
    fn school_is_back_on_the_first_day_the_group_has_it() {
        let group = with_school_days("2026-04-03", vec![spring_break()], &[2, 3, 6]);
        let entry = &group.holiday_timeline(ENGLISH, true).entries[0];
        assert_eq!(entry.days, Some(1));
        assert_eq!(entry.heading.as_deref(), Some("Back to School"));
        assert!(entry.path.ends_with("?date=2026-04-04"));
    }

    #[test]
    fn a_public_holiday_after_the_break_extends_it() {
        let monday = days_off(HolidayKind::Public, "2026-04-06", "2026-04-06", false);
        let timeline =
            school("2026-03-27", vec![monday, spring_break()]).holiday_timeline(ENGLISH, true);
        let days: Vec<_> = timeline.entries.iter().map(|entry| entry.days).collect();
        assert_eq!(days[..4], [Some(3), Some(2), Some(1), Some(8)]);
        assert_eq!(days[days.len() - 2..], [Some(1), None]);
        assert_eq!(timeline.entries[3].detail.as_deref(), Some("Tue, Apr 7"));
    }

    #[test]
    fn a_countdown_lasts_through_a_summer_break() {
        let timeline = school("2026-07-01", vec![break_of("2026-12-23", "2027-01-08")])
            .holiday_timeline(ENGLISH, true);
        assert_eq!(timeline.entries.len(), 121);
        assert!(timeline.entries[120].expired);
    }

    #[test]
    fn a_day_changes_at_its_lessons_starts_and_ends() {
        let changes = [
            SubstitutionDto {
                room: Some("B12".to_owned()),
                subject: Some("biology".to_owned()),
                duration: Some(2),
                ..change(1, "2026-03-23")
            },
            SubstitutionDto {
                cancelled: true,
                ..change(2, "2026-03-23")
            },
        ];
        let lessons = [
            lesson(1, 5, 1, None),
            lesson(2, 5, 3, None),
            lesson(3, 5, 4, None),
        ];
        let timeline = school("2026-03-27", vec![spring_break()]).schedule_timeline(
            ENGLISH,
            &lessons,
            &changes,
            &[],
        );

        let entries = &timeline.entries;
        // The cancelled lesson is gone.
        assert_eq!(titles(&entries[0]), ["Biology", "Math"]);
        assert_eq!(entries[0].heading.as_deref(), Some("Today"));
        assert_eq!(entries[1].at, "2026-03-27T08:00");
        let now = &entries[1].rows.as_ref().unwrap()[0];
        assert_eq!((now.detail.as_str(), now.active), ("B12", Some(true)));
        assert_eq!(now.label, "8:00–9:40 AM");
        assert_eq!(now.start.as_deref(), Some("8:00 AM"));
        assert!(
            now.path
                .ends_with(&format!("/schedule/2026-03-27/{}", Uuid::from_u128(1)))
        );
        assert_eq!(entries[2].at, "2026-03-27T09:40");
        assert_eq!(titles(&entries[2]), ["Math"]);
        assert!(entries.last().unwrap().expired);
    }

    #[test]
    fn lessons_follow_the_groups_school_days() {
        let lessons = [lesson(1, 5, 1, None), lesson(2, 6, 1, None)];
        let timeline = with_school_days("2026-03-27", vec![], &[1, 6]).schedule_timeline(
            ENGLISH,
            &lessons,
            &[],
            &[],
        );
        let entry = &timeline.entries[0];
        assert!(entry.path.ends_with("?date=2026-03-28"));
        assert_eq!(titles(entry).len(), 1);
    }

    #[test]
    fn a_lesson_of_b_weeks_waits_for_its_week() {
        let ab_weeks = AbWeeks::try_from(vec![AbWeekStart {
            from: WeekStart::try_from(date("2026-03-23")).unwrap(),
            week: AbWeek::A,
        }])
        .unwrap();
        let group = School {
            timetables: Timetables::new(
                vec![Timetable {
                    has_ab_weeks: true,
                    ..timetable(1, None)
                }],
                Some(ab_weeks),
                Vec::new(),
            ),
            ..school("2026-03-27", vec![])
        };
        let only_in_b_weeks = LessonDto {
            ab_week: Some(AbWeek::B),
            ..lesson(1, 5, 1, None)
        };
        let timeline = group.schedule_timeline(ENGLISH, &[only_in_b_weeks], &[], &[]);
        assert!(timeline.entries[0].path.ends_with("?date=2026-04-03"));
    }

    #[test]
    fn holidays_show_from_the_last_lesson_on() {
        let timeline = school("2026-03-27", vec![spring_break()]).schedule_timeline(
            ENGLISH,
            &[lesson(1, 5, 1, None)],
            &[],
            &[],
        );
        let during = shown(&timeline, "2026-03-27T08:00");
        assert_eq!(titles(during), ["Math"]);
        assert_eq!(
            during.note.as_ref().unwrap().text,
            "3 days until the holidays"
        );
        let after = shown(&timeline, "2026-03-27T12:00");
        let holidays = after.holidays.as_ref().unwrap();
        assert_eq!(holidays.detail, "10 days until school starts");
        assert_eq!(holidays.date, "Mon, Apr 6");
        assert!(after.rows.is_none() && after.note.is_none());
    }

    #[test]
    fn holidays_count_down_past_the_known_weeks() {
        let timeline = school("2026-03-27", vec![break_of("2026-03-30", "2026-05-01")])
            .schedule_timeline(ENGLISH, &[lesson(1, 5, 1, None)], &[], &[]);
        let last_day = shown(&timeline, "2026-05-03T12:00");
        assert_eq!(last_day.holidays.as_ref().unwrap().days, 1);
        let end = timeline.entries.last().unwrap();
        assert_eq!((end.at.as_str(), end.expired), ("2026-05-04T00:00", true));
    }

    #[test]
    fn lessons_are_back_the_evening_before_school() {
        let timeline = school("2026-03-27", vec![break_of("2026-03-30", "2026-03-31")])
            .schedule_timeline(ENGLISH, &[lesson(1, 3, 1, None)], &[], &[]);
        assert!(shown(&timeline, "2026-03-30T12:00").holidays.is_some());
        let evening = shown(&timeline, "2026-03-31T18:00");
        assert!(evening.holidays.is_none());
        assert_eq!(evening.heading.as_deref(), Some("Tomorrow"));
    }

    #[test]
    fn a_close_exam_goes_ahead_of_the_holidays_until_it_is_over() {
        let timeline = school("2026-03-26", vec![spring_break()]).schedule_timeline(
            ENGLISH,
            &[lesson(1, 5, 1, None)],
            &[],
            &[exam(1, "2026-04-20"), exam(2, "2026-03-27")],
        );
        let note = |time| shown(&timeline, time).note.as_ref();
        let ahead = note("2026-03-26T12:00").unwrap();
        assert_eq!(ahead.text, "Exam tomorrow: Biology");
        assert!(ahead.path.ends_with(&Uuid::from_u128(2).to_string()));
        assert_eq!(
            note("2026-03-27T08:00").unwrap().text,
            "Exam today: Biology"
        );
        assert!(note("2026-03-27T12:00").is_none());
    }

    #[test]
    fn a_day_off_is_named_and_far_holidays_are_not() {
        let holidays = vec![
            days_off(HolidayKind::Public, "2026-03-27", "2026-03-27", false),
            break_of("2026-07-01", "2026-08-01"),
        ];
        let timeline = school("2026-03-26", holidays).schedule_timeline(
            ENGLISH,
            &[lesson(1, 1, 1, None)],
            &[],
            &[],
        );
        assert!(shown(&timeline, "2026-03-26T12:00").note.is_none());
        let day_off = shown(&timeline, "2026-03-27T12:00");
        assert_eq!(day_off.note.as_ref().unwrap().text, "Spring Break");
        assert_eq!(titles(day_off), ["Math"]);
    }

    fn task(id: u128, due_on: &str, latest: Option<&str>) -> Task {
        Task {
            item: ItemDto {
                id: Uuid::from_u128(id),
                category: ItemCategory::Exam,
                r#type: None,
                title: "Read".to_owned(),
                subject_id: Some(Uuid::nil()),
                course_id: None,
                subject_name: "biology".to_owned(),
                course_name: None,
                takes_course: true,
                description: "private".to_owned(),
                attachments: vec![],
                due_date: DateTime::UNIX_EPOCH,
                due_time: None,
                individual_dates: latest.map(|latest| IndividualDatesDto {
                    latest_date: date(latest),
                    in_lessons: true,
                }),
                length_mins: None,
                created_by: None,
                created_by_name: None,
                created_by_email: None,
                editors: vec![],
                editor_note: String::new(),
                can_generate_solution: false,
                solution: None,
                created_at: DateTime::UNIX_EPOCH,
                updated_at: DateTime::UNIX_EPOCH,
            },
            due_on: date(due_on),
        }
    }

    #[test]
    fn a_task_shows_until_its_last_possible_day() {
        let timeline = task_timeline(
            ENGLISH,
            GROUP,
            "Europe/Berlin".to_owned(),
            date("2026-03-27"),
            vec![
                task(2, "2026-03-28", Some("2026-03-29")),
                task(1, "2026-03-27", None),
                task(3, "2026-03-26", None),
            ],
        );
        let labels: Vec<Vec<&str>> = timeline
            .entries
            .iter()
            .map(|entry| {
                entry
                    .rows
                    .iter()
                    .flatten()
                    .map(|row| row.label.as_str())
                    .collect()
            })
            .collect();
        assert_eq!(labels[0], ["Today", "Mar 28–29"]);
        assert_eq!(labels[1], ["Mar 28–29"]);
        assert_eq!(labels[2], ["Mar 28–29"]);
        assert!(labels[3].is_empty());
        assert!(timeline.entries[7].expired);
    }

    #[test]
    fn only_an_exam_the_member_takes_on_one_day_is_noted() {
        assert!(task(1, "2026-03-27", None).as_exam().is_some());
        assert!(
            task(1, "2026-03-27", Some("2026-03-29"))
                .as_exam()
                .is_none()
        );
        let mut presentation = task(1, "2026-03-27", None);
        presentation.item.r#type = Some(ItemType::Presentation);
        assert!(presentation.as_exam().is_none());
        let mut of_others = task(1, "2026-03-27", None);
        of_others.item.takes_course = false;
        assert!(of_others.as_exam().is_none());
    }

    #[test]
    fn absent_fields_are_left_out() {
        let entry = WidgetEntry {
            at: "2026-03-27T00:00".to_owned(),
            path: "/".to_owned(),
            ..WidgetEntry::default()
        };
        assert_eq!(
            serde_json::to_value(entry).unwrap(),
            serde_json::json!({ "at": "2026-03-27T00:00", "path": "/" })
        );
    }
}
