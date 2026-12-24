use chrono::{Datelike, NaiveDate, Weekday};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// A school week, named by its Monday. Any other day is rejected while
/// deserializing, so a week can only ever be named one way.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "NaiveDate", into = "NaiveDate")]
pub struct WeekStart(NaiveDate);

impl WeekStart {
    pub const fn monday(self) -> NaiveDate {
        self.0
    }
}

impl TryFrom<NaiveDate> for WeekStart {
    type Error = &'static str;

    fn try_from(date: NaiveDate) -> Result<Self, Self::Error> {
        if date.weekday() == Weekday::Mon {
            Ok(Self(date))
        } else {
            Err("A week starts on a Monday.")
        }
    }
}

impl From<WeekStart> for NaiveDate {
    fn from(week: WeekStart) -> Self {
        week.0
    }
}

/// A weekday as lessons name theirs: 1 for Monday to 7 for Sunday.
pub fn is_weekday(day: i32) -> bool {
    (1..=7).contains(&day)
}

/// The weekdays a group has school on, each once and from Monday on. There is
/// always at least one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "Vec<i32>", into = "Vec<i32>")]
pub struct SchoolDays(Vec<i32>);

impl SchoolDays {
    pub fn as_slice(&self) -> &[i32] {
        &self.0
    }

    pub fn contains(&self, day: i32) -> bool {
        self.0.contains(&day)
    }

    /// Only checked days are ever stored, so stored ones that do not read are
    /// a bug; the group still gets a usable week.
    pub fn from_stored(stored: Vec<i32>) -> Self {
        Self::try_from(stored).unwrap_or_else(|err| {
            tracing::error!("Unreadable school days: {err}");
            Self::default()
        })
    }
}

impl Default for SchoolDays {
    /// Matches the column default new groups get.
    fn default() -> Self {
        Self((1..=5).collect())
    }
}

impl TryFrom<Vec<i32>> for SchoolDays {
    type Error = &'static str;

    fn try_from(mut days: Vec<i32>) -> Result<Self, Self::Error> {
        if days.is_empty() {
            return Err("A group has school on at least one day.");
        }
        if !days.iter().copied().all(is_weekday) {
            return Err("Weekdays are numbered from 1 for Monday to 7 for Sunday.");
        }
        days.sort_unstable();
        days.dedup();
        Ok(Self(days))
    }
}

impl From<SchoolDays> for Vec<i32> {
    fn from(days: SchoolDays) -> Self {
        days.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_monday_starts_a_week() {
        let monday = NaiveDate::from_ymd_opt(2026, 10, 5).unwrap();
        let tuesday = NaiveDate::from_ymd_opt(2026, 10, 6).unwrap();

        assert_eq!(
            WeekStart::try_from(monday).map(WeekStart::monday),
            Ok(monday)
        );
        assert!(WeekStart::try_from(tuesday).is_err());
        assert!(serde_json::from_str::<WeekStart>(r#""2026-10-06""#).is_err());
        assert_eq!(
            serde_json::to_string(&WeekStart(monday)).unwrap(),
            r#""2026-10-05""#
        );
    }

    #[test]
    fn school_days_are_weekdays_in_order() {
        let days = |days: &[i32]| SchoolDays::try_from(days.to_vec());

        assert_eq!(days(&[6, 1, 2, 1]).unwrap().as_slice(), [1, 2, 6]);
        assert_eq!(days(&[7]).unwrap().as_slice(), [7]);
        assert!(days(&[]).is_err());
        assert!(days(&[0, 1]).is_err());
        assert!(days(&[1, 8]).is_err());
        assert!(serde_json::from_str::<SchoolDays>("[]").is_err());
    }
}
