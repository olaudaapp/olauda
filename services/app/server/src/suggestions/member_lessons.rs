//! The lessons a member had on a day, as the homework question looks at them,
//! and when a lesson's course meets next or met before.

use crate::{
    holidays::dto::HolidayDto,
    schedule::{
        dto::{LessonDto, SubstitutionDto},
        timetable::{DayLesson, Timetables, lesson_span, lessons_on},
    },
};
use chrono::{Days, NaiveDate, NaiveDateTime, NaiveTime};
use std::collections::HashSet;
use uuid::Uuid;

/// Homework is due in one of the next lessons, which rarely lie further
/// ahead than a holiday week.
pub const MAX_DAYS_TO_NEXT_LESSON: u64 = 14;

/// The courses a member takes in a group, and which of its subjects have any.
#[derive(Debug, Default)]
pub struct MemberCourses {
    courses: HashSet<Uuid>,
    subjects: HashSet<Uuid>,
    subjects_with_courses: HashSet<Uuid>,
}

impl MemberCourses {
    pub fn new(
        taken: impl IntoIterator<Item = (Uuid, Uuid)>,
        subjects_with_courses: impl IntoIterator<Item = Uuid>,
    ) -> Self {
        let (subjects, courses) = taken.into_iter().unzip();
        Self {
            courses,
            subjects,
            subjects_with_courses: subjects_with_courses.into_iter().collect(),
        }
    }

    /// A course's lesson is had by those who take the course. A lesson of the
    /// whole subject is had by everyone where the subject has no courses, and
    /// otherwise by those who take one of them.
    pub fn has_lesson(&self, subject_id: Uuid, course_id: Option<Uuid>) -> bool {
        match course_id {
            Some(course_id) => self.courses.contains(&course_id),
            None => {
                !self.subjects_with_courses.contains(&subject_id)
                    || self.subjects.contains(&subject_id)
            }
        }
    }
}

/// The group's schedule around a day, with its holidays.
pub struct SchoolDays<'a> {
    pub lessons: &'a [LessonDto],
    pub timetables: &'a Timetables,
    /// The changes of every week looked at.
    pub subs: &'a [SubstitutionDto],
    pub holidays: &'a [HolidayDto],
}

impl<'a> SchoolDays<'a> {
    /// The lessons on the day; none on a holiday.
    pub fn lessons_on(&self, date: NaiveDate) -> Vec<DayLesson<'a>> {
        let is_holiday = self
            .holidays
            .iter()
            .any(|holiday| holiday.start_date <= date && date <= holiday.end_date);
        if is_holiday {
            Vec::new()
        } else {
            lessons_on(date, self.lessons, self.timetables, self.subs)
        }
    }

    /// When the lesson's course meets next after the lesson: later that day,
    /// or on the first day ahead it does.
    pub fn next_lesson_start(&self, lesson: &HadLesson, date: NaiveDate) -> Option<NaiveDateTime> {
        (0..=MAX_DAYS_TO_NEXT_LESSON)
            .filter_map(|ahead| date.checked_add_days(Days::new(ahead)))
            .find_map(|day| {
                self.lessons_on(day)
                    .iter()
                    .filter(|other| other.lesson.id != lesson.lesson.id || day != date)
                    .filter(|other| lesson.meets_again_in(other))
                    .filter_map(|other| self.times(other, day))
                    .map(|(starts, _)| starts)
                    .filter(|starts| day != date || *starts > lesson.starts)
                    .min()
                    .map(|starts| day.and_time(starts))
            })
    }

    /// The member's last lesson of the course before the lesson on the day,
    /// which is the one to have given what is due in it, and its day.
    pub fn previous_lesson(
        &self,
        lesson: &HadLesson,
        date: NaiveDate,
        courses: &MemberCourses,
    ) -> Option<(NaiveDate, HadLesson<'a>)> {
        (0..=MAX_DAYS_TO_NEXT_LESSON)
            .filter_map(|back| date.checked_sub_days(Days::new(back)))
            .find_map(|day| {
                member_lessons(day, courses, self)
                    .into_iter()
                    .filter(|other| lesson.shares_course_with(other.lesson))
                    .filter(|other| day != date || other.starts < lesson.starts)
                    .max_by_key(|other| other.starts)
                    .map(|other| (day, other))
            })
    }

    fn times(&self, lesson: &DayLesson, date: NaiveDate) -> Option<(NaiveTime, NaiveTime)> {
        lesson_span(
            &self.timetables.times_on(date),
            lesson.weekday,
            lesson.period,
            lesson.periods,
        )
    }
}

/// A lesson of the member's that can have given homework, with its times.
#[derive(Debug, Clone)]
pub struct HadLesson<'a> {
    pub lesson: &'a LessonDto,
    pub subject_id: Uuid,
    pub starts: NaiveTime,
    pub ends: NaiveTime,
}

impl HadLesson<'_> {
    fn meets_again_in(&self, other: &DayLesson) -> bool {
        takes_place_for_its_subject(other) && self.shares_course_with(other.lesson)
    }

    /// Whether another lesson continues this one's course: the same subject,
    /// and the same course unless either is for the whole subject.
    fn shares_course_with(&self, other: &LessonDto) -> bool {
        other.subject_id == Some(self.subject_id)
            && (self.lesson.course_id.is_none()
                || other.course_id.is_none()
                || other.course_id == self.lesson.course_id)
    }
}

/// A Dalton lesson is time to work on any subject, and a lesson cancelled or
/// given over to another subject gives no homework for its own.
fn takes_place_for_its_subject(lesson: &DayLesson) -> bool {
    !lesson.cancelled
        && !lesson.subject_changed
        && !lesson.lesson.is_dalton
        && lesson.lesson.subject_id.is_some()
}

/// The member's lessons of the day that can have given homework, the one to
/// end last first.
pub fn member_lessons<'a>(
    date: NaiveDate,
    courses: &MemberCourses,
    school: &SchoolDays<'a>,
) -> Vec<HadLesson<'a>> {
    let mut had: Vec<HadLesson<'a>> = school
        .lessons_on(date)
        .iter()
        .filter(|lesson| takes_place_for_its_subject(lesson))
        .filter_map(|lesson| {
            let subject_id = lesson.lesson.subject_id?;
            if !courses.has_lesson(subject_id, lesson.lesson.course_id) {
                return None;
            }
            let (starts, ends) = school.times(lesson, date)?;
            Some(HadLesson {
                lesson: lesson.lesson,
                subject_id,
                starts,
                ends,
            })
        })
        .collect();
    had.sort_by_key(|lesson| std::cmp::Reverse(lesson.ends));
    had
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        common::open_holidays::HolidayKind,
        group::dto::ScheduleConfigDto,
        holidays::dto::LocalizedNameDto,
        schedule::timetable::{
            Timetable, monday_of,
            tests::{date, timetable},
        },
    };
    use chrono::{DateTime, Utc};
    use std::collections::BTreeMap;

    const MATH: Uuid = Uuid::from_u128(100);
    const PHYSICS: Uuid = Uuid::from_u128(200);
    const MATH_LK: Uuid = Uuid::from_u128(101);
    const MATH_GK: Uuid = Uuid::from_u128(102);

    // A Monday.
    const MONDAY: &str = "2026-11-23";

    /// One timetable without breaks.
    fn timetables() -> Timetables {
        let timetable = Timetable {
            config: ScheduleConfigDto {
                breaks: BTreeMap::new(),
                day_breaks: BTreeMap::new(),
                ..ScheduleConfigDto::default()
            },
            ..timetable(1, None)
        };
        Timetables::new(vec![timetable], None, Vec::new())
    }

    fn lesson(id: u128, day: i32, slot: i32, subject: Uuid, course: Option<Uuid>) -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(id),
            day,
            slot,
            duration: 1,
            room: None,
            subject_id: Some(subject),
            subject_name: Some("math".to_owned()),
            course_id: course,
            course_name: None,
            is_dalton: false,
            ab_week: None,
            valid_from: None,
            valid_until: None,
        }
    }

    fn change(lesson: u128, date: NaiveDate) -> SubstitutionDto {
        SubstitutionDto {
            id: Uuid::new_v4(),
            lesson_id: Uuid::from_u128(lesson),
            course_id: None,
            week_start: monday_of(date),
            day: None,
            slot: None,
            duration: None,
            subject: None,
            room: None,
            cancelled: false,
            created_at: DateTime::<Utc>::from_timestamp(0, 0).unwrap(),
        }
    }

    fn holiday(first: &str, last: &str) -> HolidayDto {
        HolidayDto {
            kind: HolidayKind::School,
            start_date: date(first),
            end_date: date(last),
            name: LocalizedNameDto {
                de: "Ferien".to_owned(),
                en: "Holidays".to_owned(),
                es: "Vacaciones".to_owned(),
                fr: "Vacances".to_owned(),
                tr: "Tatil".to_owned(),
            },
            added_by_group: false,
        }
    }

    fn time(text: &str) -> NaiveTime {
        NaiveTime::parse_from_str(text, "%H:%M").unwrap()
    }

    fn ids(lessons: &[HadLesson]) -> Vec<u128> {
        lessons.iter().map(|had| had.lesson.id.as_u128()).collect()
    }

    fn had_on<'a>(
        school: &SchoolDays<'a>,
        day: NaiveDate,
        courses: &MemberCourses,
    ) -> Vec<HadLesson<'a>> {
        member_lessons(day, courses, school)
    }

    #[test]
    fn a_member_has_the_lessons_of_their_courses_the_latest_first() {
        let lessons = [
            lesson(1, 1, 1, MATH, Some(MATH_LK)),
            lesson(2, 1, 2, MATH, Some(MATH_GK)),
            lesson(3, 1, 3, PHYSICS, None),
            lesson(4, 1, 4, MATH, None),
        ];
        let timetables = timetables();
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &[],
            holidays: &[],
        };
        let courses = MemberCourses::new([(MATH, MATH_LK)], [MATH]);

        let had = had_on(&school, date(MONDAY), &courses);
        // Physics has no courses, so everyone has it; the whole subject's
        // math lesson belongs to everyone taking a math course.
        assert_eq!(ids(&had), [4, 3, 1]);
        assert_eq!((had[2].starts, had[2].ends), (time("08:00"), time("08:45")));

        let without_math = MemberCourses::new([], [MATH]);
        assert_eq!(ids(&had_on(&school, date(MONDAY), &without_math)), [3]);
    }

    #[test]
    fn lessons_without_homework_of_their_own_are_left_out() {
        let mut dalton = lesson(4, 1, 4, PHYSICS, None);
        dalton.is_dalton = true;
        let lessons = [
            lesson(1, 1, 1, MATH, None),
            lesson(2, 1, 2, MATH, None),
            lesson(3, 1, 3, MATH, None),
            dalton,
        ];
        let mut cancelled = change(1, date(MONDAY));
        cancelled.cancelled = true;
        let mut given_away = change(2, date(MONDAY));
        given_away.subject = Some("physics".to_owned());
        let subs = [cancelled, given_away];
        let timetables = timetables();
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &subs,
            holidays: &[],
        };

        let had = had_on(&school, date(MONDAY), &MemberCourses::default());
        assert_eq!(ids(&had), [3]);
    }

    #[test]
    fn holidays_have_no_lessons() {
        let lessons = [lesson(1, 1, 1, MATH, None)];
        let timetables = timetables();
        let holidays = [holiday("2026-11-23", "2026-11-27")];
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &[],
            holidays: &holidays,
        };

        assert!(had_on(&school, date(MONDAY), &MemberCourses::default()).is_empty());
    }

    #[test]
    fn the_next_lesson_may_be_later_the_same_day() {
        let lessons = [
            lesson(1, 1, 1, MATH, Some(MATH_LK)),
            lesson(2, 1, 5, MATH, Some(MATH_LK)),
            lesson(3, 1, 3, MATH, Some(MATH_GK)),
        ];
        let timetables = timetables();
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &[],
            holidays: &[],
        };
        let courses = MemberCourses::new([(MATH, MATH_LK)], [MATH]);
        let had = had_on(&school, date(MONDAY), &courses);
        let first = had.iter().find(|had| had.lesson.id.as_u128() == 1).unwrap();
        let last = had.iter().find(|had| had.lesson.id.as_u128() == 2).unwrap();

        // The other course's lesson in between is not this course's.
        assert_eq!(
            school.next_lesson_start(first, date(MONDAY)),
            Some(date(MONDAY).and_time(time("11:00")))
        );
        // The same lesson recurs a week later.
        assert_eq!(
            school.next_lesson_start(last, date(MONDAY)),
            Some(date("2026-11-30").and_time(time("08:00")))
        );
    }

    #[test]
    fn the_next_lesson_skips_holidays_and_cancellations() {
        let lessons = [lesson(1, 1, 1, MATH, None), lesson(2, 3, 2, MATH, None)];
        let mut cancelled = change(2, date(MONDAY));
        cancelled.cancelled = true;
        let subs = [cancelled];
        let timetables = timetables();
        let holidays = [holiday("2026-11-30", "2026-12-04")];
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &subs,
            holidays: &holidays,
        };
        let had = had_on(&school, date(MONDAY), &MemberCourses::default());
        let monday = had.iter().find(|had| had.lesson.id.as_u128() == 1).unwrap();

        assert_eq!(
            school.next_lesson_start(monday, date(MONDAY)),
            Some(date("2026-12-07").and_time(time("08:00")))
        );
    }

    #[test]
    fn the_previous_lesson_is_the_last_one_the_member_had() {
        let lessons = [
            lesson(1, 1, 1, MATH, Some(MATH_LK)),
            lesson(2, 2, 1, MATH, Some(MATH_GK)),
            lesson(3, 3, 1, MATH, None),
            lesson(4, 3, 5, MATH, Some(MATH_LK)),
        ];
        let timetables = timetables();
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &[],
            holidays: &[],
        };
        let courses = MemberCourses::new([(MATH, MATH_LK)], [MATH]);
        let wednesday = date("2026-11-25");
        let had = had_on(&school, wednesday, &courses);
        let previous = |id: u128| {
            let lesson = had
                .iter()
                .find(|had| had.lesson.id.as_u128() == id)
                .unwrap();
            school
                .previous_lesson(lesson, wednesday, &courses)
                .map(|(day, had)| (day, had.lesson.id.as_u128()))
        };

        // Tuesday's lesson is another course's.
        assert_eq!(previous(3), Some((date(MONDAY), 1)));
        assert_eq!(previous(4), Some((wednesday, 3)));
    }

    #[test]
    fn the_previous_lesson_is_one_that_took_place() {
        let lessons = [lesson(1, 1, 1, MATH, None), lesson(2, 3, 1, MATH, None)];
        let mut cancelled = change(1, date("2026-11-30"));
        cancelled.cancelled = true;
        let subs = [cancelled];
        let timetables = timetables();
        let holidays = [holiday("2026-11-25", "2026-11-27")];
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &subs,
            holidays: &holidays,
        };
        let courses = MemberCourses::default();
        let wednesday = date("2026-12-02");
        let had = had_on(&school, wednesday, &courses);

        let previous = school.previous_lesson(&had[0], wednesday, &courses);
        assert_eq!(previous.map(|(day, _)| day), Some(date(MONDAY)));
    }

    #[test]
    fn no_next_lesson_within_two_weeks_is_unknown() {
        let lessons = [lesson(1, 1, 1, MATH, None)];
        let timetables = timetables();
        let holidays = [holiday("2026-11-24", "2026-12-31")];
        let school = SchoolDays {
            lessons: &lessons,
            timetables: &timetables,
            subs: &[],
            holidays: &holidays,
        };
        let had = had_on(&school, date(MONDAY), &MemberCourses::default());

        assert_eq!(school.next_lesson_start(&had[0], date(MONDAY)), None);
    }
}
