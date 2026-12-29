//! The days a lesson is like it is. The app gets each lesson once for as long
//! as it stays the same, however many timetables that takes.

use super::dto::LessonDto;
use chrono::NaiveDate;

/// A run of days without a beginning or an end where it has none.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stretch {
    pub first: Option<NaiveDate>,
    pub last: Option<NaiveDate>,
}

/// The lesson on those of its days that lie in the stretch, if any do.
pub fn within(lesson: &LessonDto, days: Stretch) -> Option<LessonDto> {
    let valid_from = lesson.valid_from.max(days.first);
    let valid_until = match (lesson.valid_until, days.last) {
        (Some(own), Some(last)) => Some(own.min(last)),
        (own, last) => own.or(last),
    };
    let is_over_before_it_starts = valid_from
        .zip(valid_until)
        .is_some_and(|(first, last)| last < first);
    (!is_over_before_it_starts).then(|| LessonDto {
        valid_from,
        valid_until,
        ..lesson.clone()
    })
}

/// Joins what follows on a lesson and is the same.
pub fn in_stretches(mut lessons: Vec<LessonDto>) -> Vec<LessonDto> {
    // `None` sorts first, as the group's first timetable does.
    lessons.sort_by_key(|lesson| (lesson.id, lesson.valid_from));

    let mut stretches: Vec<LessonDto> = Vec::with_capacity(lessons.len());
    for lesson in lessons {
        match stretches.last_mut() {
            Some(previous) if goes_on(previous, &lesson) => {
                previous.valid_until = lesson.valid_until;
            }
            _ => stretches.push(lesson),
        }
    }
    stretches
}

fn goes_on(previous: &LessonDto, next: &LessonDto) -> bool {
    let whenever = |lesson: &LessonDto| LessonDto {
        valid_from: None,
        valid_until: None,
        ..lesson.clone()
    };
    let day_after = previous.valid_until.and_then(|last| last.succ_opt());
    day_after.is_some() && day_after == next.valid_from && whenever(previous) == whenever(next)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schedule::timetable::tests::{date, lesson};

    fn days(first: Option<&str>, last: Option<&str>) -> Stretch {
        Stretch {
            first: first.map(date),
            last: last.map(date),
        }
    }

    const AUTUMN: (Option<&str>, Option<&str>) = (None, Some("2026-11-01"));
    const WINTER: (Option<&str>, Option<&str>) = (Some("2026-11-02"), Some("2027-02-07"));
    const SPRING: (Option<&str>, Option<&str>) = (Some("2027-02-08"), None);

    fn during(lesson: &LessonDto, (first, last): (Option<&str>, Option<&str>)) -> LessonDto {
        within(lesson, days(first, last)).unwrap()
    }

    fn stretches_of(lessons: &[LessonDto]) -> Vec<Stretch> {
        lessons
            .iter()
            .map(|lesson| Stretch {
                first: lesson.valid_from,
                last: lesson.valid_until,
            })
            .collect()
    }

    #[test]
    fn a_lesson_that_never_changed_is_listed_once() {
        let math = lesson(1, 1, 1, None);
        let lessons = [AUTUMN, WINTER, SPRING].map(|days| during(&math, days));

        let listed = in_stretches(lessons.into());
        assert_eq!(stretches_of(&listed), [days(None, None)]);
    }

    #[test]
    fn a_lesson_is_listed_again_once_it_changed() {
        let before = lesson(1, 1, 1, None);
        let after = LessonDto {
            room: Some("B2".to_owned()),
            ..before.clone()
        };

        let listed = in_stretches(vec![
            during(&after, SPRING),
            during(&before, WINTER),
            during(&before, AUTUMN),
        ]);
        assert_eq!(
            stretches_of(&listed),
            [
                days(None, Some("2027-02-07")),
                days(Some("2027-02-08"), None)
            ]
        );
        assert_eq!(listed[1].room.as_deref(), Some("B2"));
    }

    #[test]
    fn a_lesson_that_paused_has_a_gap() {
        let math = lesson(1, 1, 1, None);

        let listed = in_stretches(vec![during(&math, AUTUMN), during(&math, SPRING)]);
        assert_eq!(listed.len(), 2);
        assert!(
            !listed
                .iter()
                .any(|lesson| lesson.is_in_effect(date("2026-12-07")))
        );
    }

    #[test]
    fn different_lessons_never_join() {
        let listed = in_stretches(vec![
            during(&lesson(1, 1, 1, None), AUTUMN),
            during(&lesson(2, 1, 1, None), WINTER),
        ]);
        assert_eq!(listed.len(), 2);
    }

    #[test]
    fn a_lesson_keeps_only_its_days_in_a_stretch() {
        let winter = during(&lesson(1, 1, 1, None), WINTER);

        let january = within(&winter, days(Some("2027-01-01"), None)).unwrap();
        assert_eq!(
            stretches_of(&[january]),
            [days(Some("2027-01-01"), Some("2027-02-07"))]
        );
        let last_day = within(&winter, days(Some("2027-02-07"), Some("2027-02-07")));
        assert!(last_day.is_some());
        assert!(within(&winter, days(Some("2027-02-08"), None)).is_none());
        assert!(within(&winter, days(None, Some("2026-11-01"))).is_none());
    }
}
