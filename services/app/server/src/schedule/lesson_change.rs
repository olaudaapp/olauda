//! One lesson's change for one week, worked out from what is wanted of the
//! lesson. The app's form shows the change a lesson already has and saves the
//! whole of it again; whoever only knows what is to be different, such as an
//! AI assistant or an announcement, adds to that change here.

use super::dto::{LessonDto, SubstitutionDto};
use crate::{common::school_week::WeekStart, group::dto::ScheduleSubDto};
use uuid::Uuid;

/// How a lesson takes place in one week.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Change {
    AsScheduled,
    /// As in the app, a cancellation holds nothing else.
    Cancelled,
    Different(Difference),
}

/// What is `None` stays as scheduled.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Difference {
    pub weekday: Option<i32>,
    pub period: Option<i32>,
    pub periods: Option<i32>,
    pub subject: Option<String>,
    pub room: Option<String>,
}

impl Difference {
    /// The last period of the lesson with this difference.
    pub fn last_period(&self, lesson: &LessonDto) -> i32 {
        let starts = self.period.unwrap_or(lesson.slot);
        starts + self.periods.unwrap_or(lesson.duration).max(1) - 1
    }
}

impl Change {
    /// The change a lesson has in a week, if any.
    pub fn of(lesson: &LessonDto, current: Option<&SubstitutionDto>) -> Self {
        match current {
            None => Self::AsScheduled,
            Some(change) if change.cancelled => Self::Cancelled,
            Some(change) => Self::unless_as_scheduled(
                lesson,
                Difference {
                    weekday: change.day,
                    period: change.slot,
                    periods: change.duration,
                    subject: change.subject.clone(),
                    room: change.room.clone(),
                },
            ),
        }
    }

    /// The lesson's change once this one is added to the `current` one. What
    /// a cancelled lesson was before no longer counts.
    pub fn added_to(self, current: Option<&SubstitutionDto>, lesson: &LessonDto) -> Self {
        let Self::Different(wanted) = self else {
            return self;
        };
        let before = match Self::of(lesson, current) {
            Self::Different(before) => before,
            Self::AsScheduled | Self::Cancelled => Difference::default(),
        };
        Self::unless_as_scheduled(
            lesson,
            Difference {
                weekday: wanted.weekday.or(before.weekday),
                period: wanted.period.or(before.period),
                periods: wanted.periods.or(before.periods),
                subject: wanted.subject.or(before.subject),
                room: wanted.room.or(before.room),
            },
        )
    }

    /// Naming what is so anyway changes nothing.
    fn unless_as_scheduled(lesson: &LessonDto, difference: Difference) -> Self {
        let difference = Difference {
            weekday: difference.weekday.filter(|day| *day != lesson.day),
            period: difference.period.filter(|period| *period != lesson.slot),
            periods: difference
                .periods
                .filter(|periods| *periods != lesson.duration),
            subject: difference
                .subject
                .filter(|subject| Some(subject) != lesson.subject_name.as_ref()),
            room: difference
                .room
                .filter(|room| Some(room) != lesson.room.as_ref()),
        };
        if difference == Difference::default() {
            Self::AsScheduled
        } else {
            Self::Different(difference)
        }
    }

    /// What to save for the lesson; none for one that is as scheduled, which
    /// has no change.
    pub fn into_dto(
        self,
        lesson_id: Uuid,
        week_start: WeekStart,
        course_id: Option<Uuid>,
    ) -> Option<ScheduleSubDto> {
        let (cancelled, difference) = match self {
            Self::AsScheduled => return None,
            Self::Cancelled => (true, Difference::default()),
            Self::Different(difference) => (false, difference),
        };
        Some(ScheduleSubDto {
            lesson_id,
            week_start,
            course_id,
            day: difference.weekday,
            slot: difference.period,
            duration: difference.periods,
            subject: difference.subject,
            room: difference.room,
            cancelled: Some(cancelled),
        })
    }
}

/// The course the lesson's change is for; none means everyone who has it.
pub fn changed_for(lesson: &LessonDto, current: &SubstitutionDto) -> Option<Uuid> {
    current.course_id.or(lesson.course_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{DateTime, Utc};

    /// Monday, periods 3 and 4, in room A1.
    fn lesson() -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(10),
            day: 1,
            slot: 3,
            duration: 2,
            room: Some("A1".to_owned()),
            subject_id: Some(Uuid::from_u128(20)),
            subject_name: Some("english".to_owned()),
            course_id: None,
            course_name: None,
            is_dalton: false,
            ab_week: None,
            valid_from: None,
            valid_until: None,
        }
    }

    /// On Wednesday and one period shorter.
    fn current() -> SubstitutionDto {
        SubstitutionDto {
            id: Uuid::from_u128(30),
            lesson_id: Uuid::from_u128(10),
            course_id: None,
            week_start: "2026-11-23".parse().unwrap(),
            day: Some(3),
            slot: None,
            duration: Some(1),
            subject: None,
            room: None,
            cancelled: false,
            created_at: DateTime::<Utc>::UNIX_EPOCH,
        }
    }

    fn in_room(name: &str) -> Change {
        Change::Different(Difference {
            room: Some(name.to_owned()),
            ..Difference::default()
        })
    }

    #[test]
    fn a_change_adds_to_the_one_there_is() {
        let change = in_room("B2").added_to(Some(&current()), &lesson());
        let expected = Difference {
            weekday: Some(3),
            periods: Some(1),
            room: Some("B2".to_owned()),
            ..Difference::default()
        };
        assert_eq!(expected.last_period(&lesson()), 3);
        assert_eq!(change, Change::Different(expected));
    }

    #[test]
    fn moving_a_lesson_back_leaves_no_change() {
        let moved = SubstitutionDto {
            duration: None,
            ..current()
        };
        let back = Change::Different(Difference {
            weekday: Some(1),
            ..Difference::default()
        });
        assert_eq!(back.added_to(Some(&moved), &lesson()), Change::AsScheduled);
        assert_eq!(in_room("A1").added_to(None, &lesson()), Change::AsScheduled);
    }

    #[test]
    fn what_a_cancelled_lesson_was_before_no_longer_counts() {
        let cancelled = SubstitutionDto {
            cancelled: true,
            ..current()
        };
        assert_eq!(Change::of(&lesson(), Some(&cancelled)), Change::Cancelled);
        assert_eq!(
            in_room("B2").added_to(Some(&cancelled), &lesson()),
            in_room("B2")
        );
        assert_eq!(
            Change::AsScheduled.added_to(Some(&cancelled), &lesson()),
            Change::AsScheduled
        );
    }

    #[test]
    fn only_a_lesson_that_changes_has_something_to_save() {
        let week = WeekStart::of("2026-11-23".parse().unwrap());
        let save = |change: Change| change.into_dto(lesson().id, week, None);

        assert!(save(Change::AsScheduled).is_none());
        assert_eq!(save(Change::Cancelled).unwrap().cancelled, Some(true));
        assert_eq!(save(in_room("B2")).unwrap().room.as_deref(), Some("B2"));
    }
}
