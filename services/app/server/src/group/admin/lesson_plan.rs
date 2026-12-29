//! Which lesson each one of a saved timetable is. A lesson stays the same
//! from one timetable to the next while its subject or course and its weekday
//! do, so the changes, notes and homework that name it stay with it.

use crate::group::dto::ScheduleLessonDto;
use std::collections::HashSet;
use uuid::Uuid;

/// What makes a lesson the one it is. Its time, length and room can change.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Identity {
    pub day: i32,
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    pub is_dalton: bool,
}

impl From<&ScheduleLessonDto> for Identity {
    fn from(lesson: &ScheduleLessonDto) -> Self {
        Self {
            day: lesson.day,
            subject_id: lesson.subject_id,
            course_id: lesson.course_id,
            is_dalton: lesson.is_dalton,
        }
    }
}

/// A lesson the edited timetable has.
#[derive(Debug, Clone)]
pub struct KnownLesson {
    pub id: Uuid,
    pub identity: Identity,
    pub slot: i32,
    /// Another timetable has it too, which it has to stay the same for.
    pub is_shared: bool,
}

/// What the lessons are saved as.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Saving {
    /// The edited timetable itself, which was wrong.
    Correction,
    /// A timetable of its own, which takes the place of the edited one.
    NewTimetable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fate {
    /// The lesson as it was, perhaps at another time or in another room.
    Kept,
    /// The lesson was entered wrongly and is corrected wherever it is named.
    Corrected,
    New,
    /// A new one for this timetable only. What names the old one on its days
    /// moves over, since the old one was never this timetable's.
    SplitFrom(Uuid),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PlannedLesson {
    pub id: Uuid,
    pub identity: Identity,
    pub fate: Fate,
}

/// What becomes of the saved lessons, in their order. The ones without an id,
/// typed in or read from a photo, are looked for among the known lessons, so
/// entering a timetable anew loses nothing.
pub fn plan_lessons(
    saved: &[ScheduleLessonDto],
    known: &[KnownLesson],
    saving: Saving,
) -> Vec<PlannedLesson> {
    // An id the timetable does not have, as someone else just removed the
    // lesson, says as little as none.
    let named = |lesson: &ScheduleLessonDto| {
        lesson
            .id
            .filter(|id| known.iter().any(|known| known.id == *id))
    };
    let all_named: HashSet<Uuid> = saved.iter().filter_map(named).collect();
    let mut unnamed: Vec<&KnownLesson> = known
        .iter()
        .filter(|lesson| !all_named.contains(&lesson.id))
        .collect();
    unnamed.sort_by_key(|lesson| lesson.slot);

    // The ones at the same time first, so another lesson of the subject that
    // day never takes their place.
    let mut found: Vec<Option<Uuid>> = saved
        .iter()
        .map(|lesson| {
            let identity = Identity::from(lesson);
            named(lesson).or_else(|| {
                take(&mut unnamed, |known| {
                    known.identity == identity && known.slot == lesson.slot
                })
            })
        })
        .collect();
    for (lesson, id) in saved.iter().zip(&mut found) {
        if id.is_none() {
            let identity = Identity::from(lesson);
            *id = take(&mut unnamed, |known| known.identity == identity);
        }
    }

    saved
        .iter()
        .zip(found)
        .map(|(lesson, id)| {
            let identity = Identity::from(lesson);
            let known = id.and_then(|id| known.iter().find(|known| known.id == id));
            let new = |fate| PlannedLesson {
                id: Uuid::new_v4(),
                identity,
                fate,
            };
            let Some(known) = known else {
                return new(Fate::New);
            };
            let as_known = |fate| PlannedLesson {
                id: known.id,
                identity,
                fate,
            };
            match saving {
                _ if known.identity == identity => as_known(Fate::Kept),
                Saving::NewTimetable => new(Fate::New),
                Saving::Correction if known.is_shared => new(Fate::SplitFrom(known.id)),
                Saving::Correction => as_known(Fate::Corrected),
            }
        })
        .collect()
}

fn take(lessons: &mut Vec<&KnownLesson>, is_it: impl Fn(&KnownLesson) -> bool) -> Option<Uuid> {
    let index = lessons.iter().position(|lesson| is_it(lesson))?;
    Some(lessons.remove(index).id)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MATH: Uuid = Uuid::from_u128(100);
    const ENGLISH: Uuid = Uuid::from_u128(200);

    fn identity(day: i32, subject_id: Uuid) -> Identity {
        Identity {
            day,
            subject_id: Some(subject_id),
            course_id: None,
            is_dalton: false,
        }
    }

    fn known(id: u128, day: i32, slot: i32, subject_id: Uuid) -> KnownLesson {
        KnownLesson {
            id: Uuid::from_u128(id),
            identity: identity(day, subject_id),
            slot,
            is_shared: false,
        }
    }

    fn saved(id: Option<u128>, day: i32, slot: i32, subject_id: Uuid) -> ScheduleLessonDto {
        ScheduleLessonDto {
            id: id.map(Uuid::from_u128),
            day,
            slot,
            duration: 1,
            room: None,
            subject_id: Some(subject_id),
            course_id: None,
            is_dalton: false,
            ab_week: None,
        }
    }

    /// Each lesson's id, unless it is a new one, and what became of it.
    fn fates(
        saved: &[ScheduleLessonDto],
        known: &[KnownLesson],
        saving: Saving,
    ) -> Vec<(Option<u128>, Fate)> {
        plan_lessons(saved, known, saving)
            .into_iter()
            .map(|lesson| {
                let is_known = known.iter().any(|known| known.id == lesson.id);
                (is_known.then(|| lesson.id.as_u128()), lesson.fate)
            })
            .collect()
    }

    #[test]
    fn a_lesson_stays_itself_at_another_time_of_its_day() {
        let known = [known(1, 1, 2, MATH)];
        for saving in [Saving::Correction, Saving::NewTimetable] {
            assert_eq!(
                fates(&[saved(Some(1), 1, 5, MATH)], &known, saving),
                [(Some(1), Fate::Kept)]
            );
        }
    }

    #[test]
    fn another_subject_or_day_makes_a_new_timetables_lesson_another_one() {
        let known = [known(1, 1, 2, MATH), known(2, 1, 3, MATH)];
        let saved = [saved(Some(1), 1, 2, ENGLISH), saved(Some(2), 2, 3, MATH)];

        assert_eq!(
            fates(&saved, &known, Saving::NewTimetable),
            [(None, Fate::New), (None, Fate::New)]
        );
    }

    #[test]
    fn a_correction_changes_the_lesson_itself() {
        let known = [known(1, 1, 2, MATH)];

        assert_eq!(
            fates(&[saved(Some(1), 1, 2, ENGLISH)], &known, Saving::Correction),
            [(Some(1), Fate::Corrected)]
        );
    }

    #[test]
    fn a_correction_leaves_other_timetables_their_lesson() {
        let known = [KnownLesson {
            is_shared: true,
            ..known(1, 1, 2, MATH)
        }];

        assert_eq!(
            fates(&[saved(Some(1), 1, 2, ENGLISH)], &known, Saving::Correction),
            [(None, Fate::SplitFrom(Uuid::from_u128(1)))]
        );
    }

    #[test]
    fn lessons_read_from_a_photo_find_the_ones_they_are() {
        let known = [
            known(1, 1, 2, MATH),
            known(2, 1, 5, MATH),
            known(3, 2, 1, ENGLISH),
        ];
        let saved = [
            // Moved within its day, listed before the one that did not.
            saved(None, 1, 1, MATH),
            saved(None, 1, 5, MATH),
            saved(None, 3, 1, ENGLISH),
        ];

        assert_eq!(
            fates(&saved, &known, Saving::NewTimetable),
            [
                (Some(1), Fate::Kept),
                (Some(2), Fate::Kept),
                (None, Fate::New),
            ]
        );
    }

    #[test]
    fn no_two_lessons_become_the_same_one() {
        let known = [known(1, 1, 2, MATH)];
        let saved = [
            saved(Some(1), 1, 2, MATH),
            saved(None, 1, 2, MATH),
            saved(None, 1, 3, MATH),
        ];

        assert_eq!(
            fates(&saved, &known, Saving::Correction),
            [(Some(1), Fate::Kept), (None, Fate::New), (None, Fate::New)]
        );
    }
}
