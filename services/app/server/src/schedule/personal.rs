//! The group's lessons as one member sees them, decided as the app decides it
//! (`personalLessons` in the app's `modules/schedule/utils/personalLessons.ts`),
//! so a calendar feed or an AI assistant shows the member what the app shows.

use super::{
    dto::{CourseDto, LessonDto},
    stretches::{Stretch, within},
    timetable::Timetables,
};
use crate::common::group_type::GroupType;
use chrono::NaiveDate;
use std::{
    collections::{HashMap, HashSet},
    iter,
};
use uuid::Uuid;

/// The course a member takes of each subject they chose one of.
#[derive(Debug, Default)]
pub struct TakenCourses(pub HashMap<Uuid, Uuid>);

impl TakenCourses {
    pub fn has(&self, course_id: Uuid) -> bool {
        self.0.values().any(|taken| *taken == course_id)
    }

    fn of_subject(&self, subject_id: Uuid) -> Option<Uuid> {
        self.0.get(&subject_id).copied()
    }
}

/// The courses a member took until a day, before they took others.
#[derive(Debug)]
pub struct PastCourses {
    pub last_day: NaiveDate,
    pub courses: TakenCourses,
}

/// What decides which of the group's lessons are a member's.
#[derive(Debug, Default)]
pub struct CourseChoice {
    pub group_type: GroupType,
    /// The member finished picking their courses.
    pub chosen: bool,
    /// The member wants to see only their own courses.
    pub personalized: bool,
    pub courses: TakenCourses,
    /// The ones they took before, in order.
    pub past_courses: Vec<PastCourses>,
}

impl CourseChoice {
    pub fn only_own_courses(&self) -> bool {
        self.personalized && self.chosen
    }

    /// The courses the member took, each choice with the days it was made for.
    pub fn over_time(&self) -> impl Iterator<Item = (Stretch, &TakenCourses)> {
        let firsts = iter::once(None).chain(
            self.past_courses
                .iter()
                .map(|past| past.last_day.succ_opt()),
        );
        self.past_courses
            .iter()
            .map(|past| (Some(past.last_day), &past.courses))
            .chain(iter::once((None, &self.courses)))
            .zip(firsts)
            .map(|((last, courses), first)| (Stretch { first, last }, courses))
    }
}

/// A member's lessons under each of the group's timetables and each choice of
/// courses. A lesson for a whole subject whose course the member takes is that
/// course's lesson here, so a change made for the course applies to it, as in
/// the app.
#[derive(Debug)]
pub struct PersonalSchedule {
    pub timetables: Timetables,
    pub lessons: Vec<LessonDto>,
    /// Lessons listed although the member does not take their course, because
    /// they look at the whole group's timetable. Named by their id and the
    /// first day they are valid, as they can be the member's own at another
    /// time.
    outside_course_selection: HashSet<(Uuid, Option<NaiveDate>)>,
}

impl PersonalSchedule {
    /// Whether the member takes part in the lesson rather than only seeing it.
    pub fn attends(&self, lesson: &LessonDto) -> bool {
        !self
            .outside_course_selection
            .contains(&(lesson.id, lesson.valid_from))
    }
}

/// The member's lessons from the group's and each subject's courses.
pub fn personal_schedule(
    timetables: Timetables,
    lessons: &[LessonDto],
    subject_courses: &HashMap<Uuid, Vec<CourseDto>>,
    choice: &CourseChoice,
) -> PersonalSchedule {
    // Abitur groups schedule every course on its own, so a lesson without a
    // course there is meant for everyone.
    let courses_scheduled_individually = choice.group_type == GroupType::Abitur;
    let mut schedule = PersonalSchedule {
        timetables,
        lessons: Vec::with_capacity(lessons.len()),
        outside_course_selection: HashSet::new(),
    };

    let lessons = lessons.iter().flat_map(|lesson| {
        choice
            .over_time()
            .filter_map(|(days, taken)| Some((within(lesson, days)?, taken)))
    });
    for (mut lesson, taken) in lessons {
        let courses = lesson
            .subject_id
            .and_then(|subject_id| subject_courses.get(&subject_id))
            .map_or(&[][..], Vec::as_slice);
        let own_course = lesson
            .subject_id
            .and_then(|subject_id| taken.of_subject(subject_id));

        let outside_course_selection = match lesson.course_id {
            Some(course_id) => {
                if choice.only_own_courses() && !taken.has(course_id) {
                    continue;
                }
                choice.chosen && !taken.has(course_id)
            }
            None if !choice.only_own_courses() || courses_scheduled_individually => {
                choice.chosen
                    && !courses_scheduled_individually
                    && !courses.is_empty()
                    && own_course.is_none()
            }
            None => match own_course {
                Some(own) => {
                    lesson.course_id = Some(own);
                    // Unknown for a course that has been deleted since.
                    lesson.course_name = courses
                        .iter()
                        .find(|course| course.id == own)
                        .map(|course| course.name.clone());
                    false
                }
                None if courses.is_empty() => false,
                None => continue,
            },
        };

        if outside_course_selection {
            schedule
                .outside_course_selection
                .insert((lesson.id, lesson.valid_from));
        }
        schedule.lessons.push(lesson);
    }
    schedule
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schedule::{
        dto::SubstitutionDto,
        timetable::{
            lessons_on,
            tests::{date, one_timetable},
        },
    };

    const MATH: Uuid = Uuid::from_u128(100);
    const ENGLISH: Uuid = Uuid::from_u128(200);
    const ENGLISH_E1: Uuid = Uuid::from_u128(201);
    const ENGLISH_E2: Uuid = Uuid::from_u128(202);

    fn lesson(id: u128, subject_id: Uuid, course_id: Option<Uuid>) -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(id),
            day: 1,
            slot: 1,
            duration: 1,
            room: None,
            subject_id: Some(subject_id),
            subject_name: Some("english".to_owned()),
            course_id,
            course_name: None,
            is_dalton: false,
            ab_week: None,
            valid_from: None,
            valid_until: None,
        }
    }

    /// What the group's only timetable has for the member.
    fn schedule(lessons: &[LessonDto], choice: &CourseChoice) -> PersonalSchedule {
        personal_schedule(one_timetable(), lessons, &subject_courses(), choice)
    }

    fn subject_courses() -> HashMap<Uuid, Vec<CourseDto>> {
        let course = |id, name: &str| CourseDto {
            id,
            name: name.to_owned(),
            course_type: None,
        };
        HashMap::from([(
            ENGLISH,
            vec![course(ENGLISH_E1, "E1"), course(ENGLISH_E2, "E2")],
        )])
    }

    /// One of the English courses, or none.
    fn english(courses: &[Uuid]) -> TakenCourses {
        TakenCourses(courses.iter().map(|course| (ENGLISH, *course)).collect())
    }

    fn choice(group_type: GroupType, personalized: bool, courses: &[Uuid]) -> CourseChoice {
        CourseChoice {
            group_type,
            chosen: true,
            personalized,
            courses: english(courses),
            past_courses: Vec::new(),
        }
    }

    #[test]
    fn a_subject_lesson_becomes_the_members_course_lesson() {
        let schedule = schedule(
            &[lesson(1, ENGLISH, None), lesson(2, MATH, None)],
            &choice(GroupType::Regular, true, &[ENGLISH_E2]),
        );

        assert_eq!(schedule.lessons.len(), 2);
        let english = &schedule.lessons[0];
        assert_eq!(english.id, Uuid::from_u128(1));
        assert_eq!(english.course_id, Some(ENGLISH_E2));
        assert_eq!(english.course_name.as_deref(), Some("E2"));
        assert_eq!(schedule.lessons[1].course_id, None);
        assert!(schedule.lessons.iter().all(|l| schedule.attends(l)));
    }

    #[test]
    fn a_cancellation_for_the_members_course_reaches_their_subject_lesson() {
        let monday = date("2026-11-23");
        let cancelled_for = |course_id| SubstitutionDto {
            id: Uuid::new_v4(),
            lesson_id: Uuid::from_u128(1),
            course_id: Some(course_id),
            week_start: monday,
            day: None,
            slot: None,
            duration: None,
            subject: None,
            room: None,
            cancelled: true,
            created_at: chrono::DateTime::<chrono::Utc>::from_timestamp(0, 0).unwrap(),
        };
        let cancelled_lesson = |courses: &[Uuid], subs: &[SubstitutionDto]| {
            let schedule = schedule(
                &[lesson(1, ENGLISH, None)],
                &choice(GroupType::Regular, true, courses),
            );
            lessons_on(monday, &schedule.lessons, &schedule.timetables, subs)[0].cancelled
        };

        assert!(cancelled_lesson(
            &[ENGLISH_E1],
            &[cancelled_for(ENGLISH_E1)]
        ));
        assert!(!cancelled_lesson(
            &[ENGLISH_E2],
            &[cancelled_for(ENGLISH_E1)]
        ));
    }

    #[test]
    fn lessons_of_subjects_and_courses_not_taken_are_left_out() {
        let schedule = schedule(
            &[
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
                lesson(3, MATH, None),
            ],
            &choice(GroupType::Regular, true, &[]),
        );

        let ids: Vec<Uuid> = schedule.lessons.iter().map(|l| l.id).collect();
        assert_eq!(ids, [Uuid::from_u128(3)]);
    }

    #[test]
    fn the_whole_groups_timetable_marks_what_the_member_does_not_take() {
        let schedule = schedule(
            &[
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
                lesson(3, ENGLISH, Some(ENGLISH_E2)),
            ],
            &choice(GroupType::Regular, false, &[ENGLISH_E2]),
        );

        assert_eq!(schedule.lessons.len(), 3);
        let attended: Vec<bool> = schedule
            .lessons
            .iter()
            .map(|l| schedule.attends(l))
            .collect();
        assert_eq!(attended, [true, false, true]);
        assert_eq!(schedule.lessons[0].course_id, None);
    }

    #[test]
    fn abitur_lessons_without_a_course_are_everyones() {
        let schedule = schedule(
            &[lesson(1, ENGLISH, None)],
            &choice(GroupType::Abitur, true, &[]),
        );

        assert_eq!(schedule.lessons[0].course_id, None);
        assert!(schedule.attends(&schedule.lessons[0]));
    }

    #[test]
    fn before_choosing_courses_every_lesson_is_the_members() {
        let schedule = schedule(
            &[
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
            ],
            &CourseChoice {
                personalized: true,
                ..CourseChoice::default()
            },
        );

        assert_eq!(schedule.lessons.len(), 2);
        assert!(schedule.lessons.iter().all(|l| schedule.attends(l)));
    }

    #[test]
    fn past_weeks_have_the_courses_taken_then() {
        let choice = CourseChoice {
            past_courses: vec![PastCourses {
                last_day: date("2027-02-05"),
                courses: english(&[ENGLISH_E1]),
            }],
            ..choice(GroupType::Regular, true, &[ENGLISH_E2])
        };
        let schedule = schedule(
            &[
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
                lesson(3, ENGLISH, Some(ENGLISH_E2)),
            ],
            &choice,
        );
        let own_on = |day: &str| -> Vec<(u128, Option<Uuid>)> {
            lessons_on(date(day), &schedule.lessons, &schedule.timetables, &[])
                .iter()
                .map(|day| (day.lesson.id.as_u128(), day.lesson.course_id))
                .collect()
        };

        assert_eq!(
            own_on("2027-02-01"),
            [(1, Some(ENGLISH_E1)), (2, Some(ENGLISH_E1))]
        );
        assert_eq!(
            own_on("2027-02-08"),
            [(1, Some(ENGLISH_E2)), (3, Some(ENGLISH_E2))]
        );
    }

    #[test]
    fn a_course_deleted_since_still_had_its_subjects_lessons() {
        let deleted = Uuid::from_u128(203);
        let choice = CourseChoice {
            past_courses: vec![PastCourses {
                last_day: date("2027-02-05"),
                courses: english(&[deleted]),
            }],
            ..choice(GroupType::Regular, true, &[])
        };

        let schedule = schedule(&[lesson(1, ENGLISH, None)], &choice);
        assert_eq!(schedule.lessons.len(), 1);
        let english = &schedule.lessons[0];
        assert_eq!(english.course_id, Some(deleted));
        assert_eq!(english.course_name, None);
        assert_eq!(english.valid_until, Some(date("2027-02-05")));
    }

    #[test]
    fn every_day_has_one_choice_of_courses() {
        let choice = CourseChoice {
            past_courses: ["2026-10-31", "2027-01-31"]
                .map(|last_day| PastCourses {
                    last_day: date(last_day),
                    courses: TakenCourses::default(),
                })
                .into(),
            ..CourseChoice::default()
        };

        let days: Vec<Stretch> = choice.over_time().map(|(days, _)| days).collect();
        let stretch = |first: Option<&str>, last: Option<&str>| Stretch {
            first: first.map(date),
            last: last.map(date),
        };
        assert_eq!(
            days,
            [
                stretch(None, Some("2026-10-31")),
                stretch(Some("2026-11-01"), Some("2027-01-31")),
                stretch(Some("2027-02-01"), None),
            ]
        );
    }
}
