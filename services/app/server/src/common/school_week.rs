use crate::error::{AppError, AppResult};
use chrono::{Datelike, Days, NaiveDate, Weekday};
use serde::{Deserialize, Serialize};
use sqlx::PgExecutor;
use utoipa::ToSchema;
use uuid::Uuid;

/// Today's date where the group's school is.
pub async fn today_at_school(db: impl PgExecutor<'_>, tenant_id: Uuid) -> AppResult<NaiveDate> {
    sqlx::query_scalar!(
        r#"SELECT (now() AT TIME ZONE time_zone)::date AS "today!" FROM groups WHERE id = $1"#,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(AppError::group_not_found)
}

/// A school week, named by its Monday. Any other day is rejected while
/// deserializing, so a week can only ever be named one way.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "NaiveDate", into = "NaiveDate")]
pub struct WeekStart(NaiveDate);

impl WeekStart {
    /// The week a day is in.
    pub fn of(day: NaiveDate) -> Self {
        Self(day - Days::new(u64::from(day.weekday().num_days_from_monday())))
    }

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

/// The two weeks some schools alternate between.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[sqlx(type_name = "text")]
pub enum AbWeek {
    A,
    B,
}

impl AbWeek {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::A => "A",
            Self::B => "B",
        }
    }

    const fn other(self) -> Self {
        match self {
            Self::A => Self::B,
            Self::B => Self::A,
        }
    }
}

/// A week known to be an A or a B week, from which on the two alternate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
pub struct AbWeekStart {
    pub from: WeekStart,
    pub week: AbWeek,
}

/// A few entries a school year are plenty; more are a mistake.
const MAX_AB_WEEK_STARTS: usize = 200;

/// How a group's A and B weeks alternate: from each entry on until the next
/// one, in order, and back from the first. There is always at least one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "Vec<AbWeekStart>", into = "Vec<AbWeekStart>")]
pub struct AbWeeks(Vec<AbWeekStart>);

impl AbWeeks {
    /// Whether the week starting on `monday` is an A or a B week.
    pub fn week_of(&self, monday: NaiveDate) -> AbWeek {
        let next = self
            .0
            .partition_point(|start| start.from.monday() <= monday);
        let start = self.0[next.saturating_sub(1)];
        let weeks_apart = (monday - start.from.monday()).num_weeks();
        if weeks_apart % 2 == 0 {
            start.week
        } else {
            start.week.other()
        }
    }

    /// These weeks after those known before them, so past weeks stay the A and
    /// B weeks they were when the two are turned on anew. They reach back to
    /// the week starting on `first_monday`, the first they are meant for.
    pub fn after(self, known: Option<&Self>, first_monday: NaiveDate) -> Self {
        let first = self.0[0].from.monday();
        let begin = first.min(first_monday);
        let mut starts: Vec<AbWeekStart> = known
            .into_iter()
            .flat_map(|known| &known.0)
            .filter(|start| start.from.monday() < begin)
            .copied()
            .collect();
        if starts.is_empty() {
            return self;
        }
        if begin < first {
            starts.push(AbWeekStart {
                from: WeekStart(begin),
                week: self.week_of(begin),
            });
        }
        starts.extend(self.0);
        starts.drain(..starts.len().saturating_sub(MAX_AB_WEEK_STARTS));
        Self(starts)
    }

    /// Only checked weeks are ever stored, so stored ones that do not read
    /// are a bug; the group then shows every lesson.
    pub fn from_stored(stored: serde_json::Value) -> Option<Self> {
        serde_json::from_value(stored)
            .inspect_err(|err| tracing::error!("Unreadable A and B weeks: {err}"))
            .ok()
    }
}

impl TryFrom<Vec<AbWeekStart>> for AbWeeks {
    type Error = &'static str;

    fn try_from(mut starts: Vec<AbWeekStart>) -> Result<Self, Self::Error> {
        if starts.is_empty() {
            return Err("One week has to be known to be an A or a B week.");
        }
        if starts.len() > MAX_AB_WEEK_STARTS {
            return Err("There are too many weeks A and B weeks alternate from.");
        }
        starts.sort_unstable_by_key(|start| start.from);
        if starts.windows(2).any(|pair| pair[0].from == pair[1].from) {
            return Err("A week is either an A or a B week.");
        }
        Ok(Self(starts))
    }
}

impl From<AbWeeks> for Vec<AbWeekStart> {
    fn from(weeks: AbWeeks) -> Self {
        weeks.0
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

    fn ab_weeks(starts: &[(&str, AbWeek)]) -> Result<AbWeeks, &'static str> {
        let starts: Vec<AbWeekStart> = starts
            .iter()
            .map(|(from, week)| AbWeekStart {
                from: WeekStart::try_from(from.parse::<NaiveDate>().unwrap()).unwrap(),
                week: *week,
            })
            .collect();
        AbWeeks::try_from(starts)
    }

    #[test]
    fn a_and_b_weeks_alternate_from_the_known_week_both_ways() {
        let weeks = ab_weeks(&[("2026-11-02", AbWeek::A)]).unwrap();
        let week_of = |monday: &str| weeks.week_of(monday.parse().unwrap());

        assert_eq!(week_of("2026-11-02"), AbWeek::A);
        assert_eq!(week_of("2026-11-09"), AbWeek::B);
        assert_eq!(week_of("2026-11-16"), AbWeek::A);
        assert_eq!(week_of("2026-10-26"), AbWeek::B);
        assert_eq!(week_of("2026-10-19"), AbWeek::A);
        // Goes by the weeks that passed, whatever number the year gives them:
        // 2026 has a week 53.
        assert_eq!(week_of("2026-12-28"), AbWeek::A);
        assert_eq!(week_of("2027-01-04"), AbWeek::B);
    }

    #[test]
    fn another_known_week_starts_anew_and_leaves_those_before_alone() {
        let weeks = ab_weeks(&[("2027-01-11", AbWeek::B), ("2026-11-02", AbWeek::A)]).unwrap();
        let week_of = |monday: &str| weeks.week_of(monday.parse().unwrap());

        assert_eq!(week_of("2027-01-04"), AbWeek::B);
        assert_eq!(week_of("2027-01-11"), AbWeek::B);
        assert_eq!(week_of("2027-01-18"), AbWeek::A);
        assert_eq!(week_of("2026-11-09"), AbWeek::B);
    }

    #[test]
    fn weeks_turned_on_anew_leave_those_before_alone() {
        let known = ab_weeks(&[("2026-09-07", AbWeek::A)]).unwrap();
        let anew = ab_weeks(&[("2027-02-08", AbWeek::A)]).unwrap();
        let monday = |day: &str| day.parse::<NaiveDate>().unwrap();
        assert_eq!(known.week_of(monday("2027-02-01")), AbWeek::B);
        assert_eq!(known.week_of(monday("2027-02-08")), AbWeek::A);
        let other = ab_weeks(&[("2027-02-08", AbWeek::B)]).unwrap();

        let weeks = other.clone().after(Some(&known), monday("2027-02-08"));
        assert_eq!(weeks.week_of(monday("2026-09-07")), AbWeek::A);
        assert_eq!(weeks.week_of(monday("2027-02-01")), AbWeek::B);
        assert_eq!(weeks.week_of(monday("2027-02-08")), AbWeek::B);

        // Meant for weeks that are over as well, they count back to the first.
        let weeks = other.clone().after(Some(&known), monday("2027-01-11"));
        assert_eq!(weeks.week_of(monday("2027-01-04")), AbWeek::B);
        assert_eq!(weeks.week_of(monday("2027-01-11")), AbWeek::B);
        assert_eq!(weeks.week_of(monday("2027-01-18")), AbWeek::A);

        // Whoever sends the earlier ones along decides about them.
        let all = ab_weeks(&[("2026-09-07", AbWeek::B), ("2027-02-08", AbWeek::A)]).unwrap();
        assert_eq!(all.clone().after(Some(&known), monday("2027-02-08")), all);
        assert_eq!(anew.clone().after(None, monday("2027-02-08")), anew);
    }

    #[test]
    fn at_least_one_week_is_known_and_none_twice() {
        assert!(ab_weeks(&[]).is_err());
        assert!(ab_weeks(&[("2026-11-02", AbWeek::A), ("2026-11-02", AbWeek::B)]).is_err());
        assert!(serde_json::from_str::<AbWeeks>("[]").is_err());

        let json = r#"[{"from":"2026-11-02","week":"A"}]"#;
        let weeks: AbWeeks = serde_json::from_str(json).unwrap();
        assert_eq!(serde_json::to_string(&weeks).unwrap(), json);
    }
}
