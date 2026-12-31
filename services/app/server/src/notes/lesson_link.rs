//! Which occurrence of a lesson a note can be linked to.

use crate::error::AppResult;
use chrono::{Days, NaiveDate};
use sqlx::PgConnection;
use uuid::Uuid;

/// Notes are usually taken in class or after it, but one can also be about a
/// lesson still ahead, such as what the teacher said is coming. The next one
/// can be a whole summer away.
const MAX_DAYS_AHEAD: u64 = 365;

/// Older lessons are kept from earlier school years, which no one links to.
const MAX_DAYS_BACK: u64 = 2 * 365;

/// Whether a lesson can have taken place, or soon take place, on `date`: a link
/// to a far-off lesson is a mistake. Any weekday can be a school day.
pub fn is_plausible_lesson_date(date: NaiveDate, today: NaiveDate) -> bool {
    let earliest = today.checked_sub_days(Days::new(MAX_DAYS_BACK));
    let latest = today.checked_add_days(Days::new(MAX_DAYS_AHEAD));

    earliest.is_none_or(|earliest| date >= earliest) && latest.is_none_or(|latest| date <= latest)
}

/// Links what names a lesson on the days of one timetable to the lesson that
/// takes its place there.
pub async fn relink_lesson(
    db: &mut PgConnection,
    from: Uuid,
    to: Uuid,
    first_day: Option<NaiveDate>,
    last_day: Option<NaiveDate>,
) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE notes SET lesson_id = $2
           WHERE lesson_id = $1
             AND lesson_date >= COALESCE($3, '-infinity'::date)
             AND lesson_date <= COALESCE($4, 'infinity'::date)"#,
        from,
        to,
        first_day,
        last_day
    )
    .execute(db)
    .await?;
    Ok(())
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
    fn accepts_the_first_lesson_after_the_holidays() {
        assert!(is_plausible_lesson_date(day(2027, 1, 11), today()));
        assert!(is_plausible_lesson_date(day(2026, 9, 14), day(2026, 6, 11)));
    }

    #[test]
    fn refuses_lessons_far_ahead() {
        assert!(is_plausible_lesson_date(day(2027, 11, 23), today()));
        assert!(!is_plausible_lesson_date(day(2027, 11, 24), today()));
    }

    #[test]
    fn refuses_lessons_of_long_gone_years() {
        assert!(is_plausible_lesson_date(day(2025, 1, 6), today()));
        assert!(!is_plausible_lesson_date(day(2024, 11, 22), today()));
    }
}
