//! The group's lessons as one member sees them, decided as the app decides it
//! (`personalLessons` in the app's `modules/schedule/utils/personalLessons.ts`),
//! so a calendar feed or an AI assistant shows the member what the app shows.

use super::dto::{CourseDto, LessonDto};
use crate::common::{group_type::GroupType, school_week::AbWeeks};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

/// What decides which of the group's lessons are a member's.
#[derive(Debug, Default)]
pub struct CourseChoice {
    pub group_type: GroupType,
    /// The member finished picking their courses.
    pub chosen: bool,
    /// The member wants to see only their own courses.
    pub personalized: bool,
    /// The courses the member takes, at most one per subject.
    pub courses: HashSet<Uuid>,
}

impl CourseChoice {
    fn only_own_courses(&self) -> bool {
        self.personalized && self.chosen
    }

    fn takes(&self, course_id: Uuid) -> bool {
        self.courses.contains(&course_id)
    }
}

/// A member's timetable. A lesson for a whole subject whose course the member
/// takes is that course's lesson here, so a change made for the course applies
/// to it, as in the app.
#[derive(Debug, Default)]
pub struct PersonalTimetable {
    pub lessons: Vec<LessonDto>,
    /// How the group's A and B weeks alternate; none without them.
    pub ab_weeks: Option<AbWeeks>,
    /// Lessons listed although the member does not take their course, because
    /// they look at the whole group's timetable.
    outside_course_selection: HashSet<Uuid>,
}

impl PersonalTimetable {
    /// Whether the member takes part in the lesson rather than only seeing it.
    pub fn attends(&self, lesson: &LessonDto) -> bool {
        !self.outside_course_selection.contains(&lesson.id)
    }
}

/// The member's timetable from the group's lessons and each subject's courses.
pub fn personal_timetable(
    lessons: Vec<LessonDto>,
    subject_courses: &HashMap<Uuid, Vec<CourseDto>>,
    choice: &CourseChoice,
) -> PersonalTimetable {
    // Abitur groups schedule every course on its own, so a lesson without a
    // course there is meant for everyone.
    let courses_scheduled_individually = choice.group_type == GroupType::Abitur;
    let mut timetable = PersonalTimetable {
        lessons: Vec::with_capacity(lessons.len()),
        ..PersonalTimetable::default()
    };

    for mut lesson in lessons {
        let courses = lesson
            .subject_id
            .and_then(|subject_id| subject_courses.get(&subject_id))
            .map_or(&[][..], Vec::as_slice);

        let outside_course_selection = match lesson.course_id {
            Some(course_id) => {
                if choice.only_own_courses() && !choice.takes(course_id) {
                    continue;
                }
                choice.chosen && !choice.takes(course_id)
            }
            None if !choice.only_own_courses() || courses_scheduled_individually => {
                choice.chosen
                    && !courses_scheduled_individually
                    && !courses.is_empty()
                    && !courses.iter().any(|course| choice.takes(course.id))
            }
            None if courses.is_empty() => false,
            None => {
                let Some(own) = courses.iter().find(|course| choice.takes(course.id)) else {
                    continue;
                };
                lesson.course_id = Some(own.id);
                lesson.course_name = Some(own.name.clone());
                false
            }
        };

        if outside_course_selection {
            timetable.outside_course_selection.insert(lesson.id);
        }
        timetable.lessons.push(lesson);
    }
    timetable
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schedule::{dto::SubstitutionDto, timetable::lessons_on};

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
        }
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

    fn choice(group_type: GroupType, personalized: bool, courses: &[Uuid]) -> CourseChoice {
        CourseChoice {
            group_type,
            chosen: true,
            personalized,
            courses: courses.iter().copied().collect(),
        }
    }

    #[test]
    fn a_subject_lesson_becomes_the_members_course_lesson() {
        let timetable = personal_timetable(
            vec![lesson(1, ENGLISH, None), lesson(2, MATH, None)],
            &subject_courses(),
            &choice(GroupType::Regular, true, &[ENGLISH_E2]),
        );

        assert_eq!(timetable.lessons.len(), 2);
        let english = &timetable.lessons[0];
        assert_eq!(english.id, Uuid::from_u128(1));
        assert_eq!(english.course_id, Some(ENGLISH_E2));
        assert_eq!(english.course_name.as_deref(), Some("E2"));
        assert_eq!(timetable.lessons[1].course_id, None);
        assert!(timetable.lessons.iter().all(|l| timetable.attends(l)));
    }

    #[test]
    fn a_cancellation_for_the_members_course_reaches_their_subject_lesson() {
        let monday: chrono::NaiveDate = "2026-11-23".parse().unwrap();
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
            let timetable = personal_timetable(
                vec![lesson(1, ENGLISH, None)],
                &subject_courses(),
                &choice(GroupType::Regular, true, courses),
            );
            lessons_on(monday, &timetable.lessons, None, subs)[0].cancelled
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
        let timetable = personal_timetable(
            vec![
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
                lesson(3, MATH, None),
            ],
            &subject_courses(),
            &choice(GroupType::Regular, true, &[]),
        );

        let ids: Vec<Uuid> = timetable.lessons.iter().map(|l| l.id).collect();
        assert_eq!(ids, [Uuid::from_u128(3)]);
    }

    #[test]
    fn the_whole_groups_timetable_marks_what_the_member_does_not_take() {
        let timetable = personal_timetable(
            vec![
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
                lesson(3, ENGLISH, Some(ENGLISH_E2)),
            ],
            &subject_courses(),
            &choice(GroupType::Regular, false, &[ENGLISH_E2]),
        );

        assert_eq!(timetable.lessons.len(), 3);
        let attended: Vec<bool> = timetable
            .lessons
            .iter()
            .map(|l| timetable.attends(l))
            .collect();
        assert_eq!(attended, [true, false, true]);
        assert_eq!(timetable.lessons[0].course_id, None);
    }

    #[test]
    fn abitur_lessons_without_a_course_are_everyones() {
        let timetable = personal_timetable(
            vec![lesson(1, ENGLISH, None)],
            &subject_courses(),
            &choice(GroupType::Abitur, true, &[]),
        );

        assert_eq!(timetable.lessons[0].course_id, None);
        assert!(timetable.attends(&timetable.lessons[0]));
    }

    #[test]
    fn before_choosing_courses_every_lesson_is_the_members() {
        let timetable = personal_timetable(
            vec![
                lesson(1, ENGLISH, None),
                lesson(2, ENGLISH, Some(ENGLISH_E1)),
            ],
            &subject_courses(),
            &CourseChoice {
                personalized: true,
                ..CourseChoice::default()
            },
        );

        assert_eq!(timetable.lessons.len(), 2);
        assert!(timetable.lessons.iter().all(|l| timetable.attends(l)));
    }
}
