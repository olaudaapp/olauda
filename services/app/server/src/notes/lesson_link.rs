//! Which occurrence of a lesson a note can be linked to.

use chrono::{Days, NaiveDate};

/// Notes are usually taken in class or after it, sometimes ahead of a lesson,
/// such as a summary to read before it.
const MAX_DAYS_AHEAD: u64 = 7;

/// Older lessons are kept from earlier school years, which no one links to.
const MAX_DAYS_BACK: u64 = 2 * 365;

/// Whether a lesson can have taken place, or soon take place, on `date`: a link
/// to a far-off lesson is a mistake. Any weekday can be a school day.
pub fn is_plausible_lesson_date(date: NaiveDate, today: NaiveDate) -> bool {
    let earliest = today.checked_sub_days(Days::new(MAX_DAYS_BACK));
    let latest = today.checked_add_days(Days::new(MAX_DAYS_AHEAD));

    earliest.is_none_or(|earliest| date >= earliest) && latest.is_none_or(|latest| date <= latest)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(y: i32, m: u32, d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, d).unwrap()
    }

    // A Monday.
    const TODAY: (i32, u32, u32) = (2026, 11, 23);

    fn today() -> NaiveDate {
        day(TODAY.0, TODAY.1, TODAY.2)
    }

    #[test]
    fn accepts_days_around_today() {
        assert!(is_plausible_lesson_date(today(), today()));
        assert!(is_plausible_lesson_date(day(2026, 11, 20), today()));
        assert!(is_plausible_lesson_date(day(2026, 11, 28), today()));
    }

    #[test]
    fn refuses_lessons_far_ahead() {
        assert!(is_plausible_lesson_date(day(2026, 11, 30), today()));
        assert!(!is_plausible_lesson_date(day(2026, 12, 1), today()));
    }

    #[test]
    fn refuses_lessons_of_long_gone_years() {
        assert!(is_plausible_lesson_date(day(2025, 1, 6), today()));
        assert!(!is_plausible_lesson_date(day(2024, 11, 22), today()));
    }
}
