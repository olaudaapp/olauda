use super::category::{ItemCategory, ItemType};
use crate::{
    error::{AppError, AppResult},
    schedule::timetable::MAX_PERIODS,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

const MAX_SLOT: i16 = MAX_PERIODS as i16;
pub const MAX_TIME_MINS: i16 = 24 * 60 - 1;
pub const EXAM_LENGTH_STEP_MINS: i16 = 5;
pub const EXAM_LENGTH_MAX_MINS: i16 = 480;

/// When on its day a task is due.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum DueTimeDto {
    /// In the subject's lesson that day, whichever period it falls in.
    Lesson,
    /// In a specific period of the day (`1..=15`).
    Period { slot: i16 },
    /// At a time of day, in minutes since midnight (`0..=1439`).
    Time { minutes: i16 },
}

impl DueTimeDto {
    /// `(due_time_kind, due_slot, due_time_mins)` as stored, all empty without a
    /// time.
    pub const fn columns_of(
        time: Option<Self>,
    ) -> (Option<&'static str>, Option<i16>, Option<i16>) {
        match time {
            None => (None, None, None),
            Some(Self::Lesson) => (Some("lesson"), None, None),
            Some(Self::Period { slot }) => (Some("period"), Some(slot), None),
            Some(Self::Time { minutes }) => (Some("time"), None, Some(minutes)),
        }
    }

    /// Reconstructs from the three nullable storage columns.
    pub fn from_columns(
        kind: Option<&str>,
        slot: Option<i16>,
        minutes: Option<i16>,
    ) -> Option<Self> {
        match (kind, slot, minutes) {
            (Some("lesson"), None, None) => Some(Self::Lesson),
            (Some("period"), Some(slot), None) => Some(Self::Period { slot }),
            (Some("time"), None, Some(minutes)) => Some(Self::Time { minutes }),
            _ => None,
        }
    }

    pub fn validate(self) -> AppResult<()> {
        match self {
            Self::Lesson => Ok(()),
            Self::Period { slot } => {
                if !(1..=MAX_SLOT).contains(&slot) {
                    return Err(AppError::bad_request("Period must be between 1 and 15."));
                }
                Ok(())
            }
            Self::Time { minutes } => {
                if !(0..=MAX_TIME_MINS).contains(&minutes) {
                    return Err(AppError::bad_request(
                        "Time of day must be between 0 and 1439 minutes.",
                    ));
                }
                Ok(())
            }
        }
    }
}

/// Date range for exams where students are examined in turns.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IndividualDatesDto {
    /// Last day a student can be due on, `YYYY-MM-DD` (on or after `dueDate`).
    pub latest_date: NaiveDate,
    /// Whether every student's date falls in one of the subject's lessons.
    pub in_lessons: bool,
}

impl IndividualDatesDto {
    /// `(due_latest_date, individual_in_lessons)` as stored.
    pub fn columns_of(dates: Option<Self>) -> (Option<NaiveDate>, Option<bool>) {
        dates
            .map(|dates| (dates.latest_date, dates.in_lessons))
            .unzip()
    }

    pub const fn from_columns(
        latest_date: Option<NaiveDate>,
        in_lessons: Option<bool>,
    ) -> Option<Self> {
        match (latest_date, in_lessons) {
            (Some(latest_date), Some(in_lessons)) => Some(Self {
                latest_date,
                in_lessons,
            }),
            _ => None,
        }
    }
}

/// Exams students take in turns, which can spread over several lessons or days.
pub const fn allows_individual_dates(item_type: Option<ItemType>) -> bool {
    matches!(
        item_type,
        Some(ItemType::OralExam | ItemType::Presentation | ItemType::PracticalExam)
    )
}

/// Validates all timing fields against each other and the task's category/type.
pub fn validate_timing(
    category: ItemCategory,
    item_type: Option<ItemType>,
    earliest_date: Option<NaiveDate>,
    due_time: Option<DueTimeDto>,
    individual_dates: Option<IndividualDatesDto>,
    length_mins: Option<i16>,
) -> AppResult<()> {
    if let Some(time) = due_time {
        time.validate()?;
    }

    if let Some(individual) = individual_dates {
        if category != ItemCategory::Exam || !allows_individual_dates(item_type) {
            return Err(AppError::bad_request(
                "Individual dates are only allowed for oral exams, practical exams, and presentations.",
            ));
        }
        if due_time.is_some() {
            return Err(AppError::bad_request(
                "Individual dates cannot be combined with a due time.",
            ));
        }
        if let Some(earliest) = earliest_date
            && individual.latest_date < earliest
        {
            return Err(AppError::bad_request(
                "Latest date cannot be before earliest date.",
            ));
        }
    }

    if let Some(length) = length_mins {
        if category != ItemCategory::Exam {
            return Err(AppError::bad_request("Duration is only allowed for exams."));
        }
        if !(EXAM_LENGTH_STEP_MINS..=EXAM_LENGTH_MAX_MINS).contains(&length)
            || length % EXAM_LENGTH_STEP_MINS != 0
        {
            return Err(AppError::bad_request(
                "Exam duration must be a multiple of 5 minutes between 5 and 480.",
            ));
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(y: i32, m: u32, d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, d).unwrap()
    }

    #[test]
    fn round_trips_due_time_columns_and_json() {
        for (time, expected_json) in [
            (DueTimeDto::Lesson, r#"{"kind":"lesson"}"#),
            (
                DueTimeDto::Period { slot: 4 },
                r#"{"kind":"period","slot":4}"#,
            ),
            (
                DueTimeDto::Time { minutes: 1080 },
                r#"{"kind":"time","minutes":1080}"#,
            ),
        ] {
            let (kind, slot, mins) = DueTimeDto::columns_of(Some(time));
            assert_eq!(DueTimeDto::from_columns(kind, slot, mins), Some(time));
            assert_eq!(serde_json::to_string(&time).unwrap(), expected_json);
            assert_eq!(
                serde_json::from_str::<DueTimeDto>(expected_json).unwrap(),
                time
            );
        }
        assert_eq!(DueTimeDto::from_columns(None, None, None), None);
    }

    #[test]
    fn rejects_out_of_range_period_and_time() {
        assert!(DueTimeDto::Period { slot: 0 }.validate().is_err());
        assert!(DueTimeDto::Period { slot: 16 }.validate().is_err());
        assert!(DueTimeDto::Period { slot: 1 }.validate().is_ok());
        assert!(DueTimeDto::Period { slot: 15 }.validate().is_ok());

        assert!(DueTimeDto::Time { minutes: -1 }.validate().is_err());
        assert!(DueTimeDto::Time { minutes: 1440 }.validate().is_err());
        assert!(DueTimeDto::Time { minutes: 0 }.validate().is_ok());
        assert!(DueTimeDto::Time { minutes: 1439 }.validate().is_ok());
    }

    #[test]
    fn validates_individual_dates_and_length_rules() {
        let individual = IndividualDatesDto {
            latest_date: date(2026, 10, 20),
            in_lessons: true,
        };

        assert!(
            validate_timing(
                ItemCategory::Exam,
                Some(ItemType::OralExam),
                Some(date(2026, 10, 13)),
                None,
                Some(individual),
                Some(30),
            )
            .is_ok()
        );

        // Latest before earliest is rejected.
        assert!(
            validate_timing(
                ItemCategory::Exam,
                Some(ItemType::OralExam),
                Some(date(2026, 10, 21)),
                None,
                Some(individual),
                None,
            )
            .is_err()
        );

        // Combining individual dates with a due time is rejected.
        assert!(
            validate_timing(
                ItemCategory::Exam,
                Some(ItemType::Presentation),
                Some(date(2026, 10, 13)),
                Some(DueTimeDto::Lesson),
                Some(individual),
                None,
            )
            .is_err()
        );

        // Individual dates are rejected for written exams and assignments.
        assert!(
            validate_timing(
                ItemCategory::Exam,
                Some(ItemType::WrittenExam),
                Some(date(2026, 10, 13)),
                None,
                Some(individual),
                None,
            )
            .is_err()
        );
        assert!(
            validate_timing(
                ItemCategory::Assignment,
                Some(ItemType::Homework),
                Some(date(2026, 10, 13)),
                None,
                Some(individual),
                None,
            )
            .is_err()
        );

        // Length is only for exams, in 5-minute steps up to 480.
        assert!(
            validate_timing(
                ItemCategory::Assignment,
                Some(ItemType::Homework),
                None,
                Some(DueTimeDto::Time { minutes: 1080 }),
                None,
                Some(45),
            )
            .is_err()
        );
        assert!(validate_timing(ItemCategory::Exam, None, None, None, None, Some(12)).is_err());
        assert!(validate_timing(ItemCategory::Exam, None, None, None, None, Some(485)).is_err());
        assert!(validate_timing(ItemCategory::Exam, None, None, None, None, Some(480)).is_ok());
        assert!(validate_timing(ItemCategory::Exam, None, None, None, None, Some(90)).is_ok());
    }
}
