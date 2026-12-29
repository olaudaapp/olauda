//! What a group makes of its days off: the ones it adds itself, and the
//! holidays of its region it has school on.

use super::{
    dto::{
        DayOffDto, DaysOffDto, HolidayDto, LocalizedNameDto, RegionHolidayDto, SaveDayOffDto,
        SetHolidayDto,
    },
    handlers::HOLIDAY_YEARS_AROUND_NOW,
    service::HolidayService,
};
use crate::{
    common::{
        names::{DAY_OFF_NAME_MAX_CHARS, DisplayName},
        open_holidays::HolidayKind,
    },
    error::{AppError, AppResult},
    realtime::event::{GroupTopic, Notice, publish},
};
use chrono::{Datelike, NaiveDate, Utc};
use serde_json::json;
use sqlx::PgConnection;
use uuid::Uuid;

/// What tells the holidays of a region apart: no two of a kind are listed for
/// the same days.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct HolidayKey {
    kind: HolidayKind,
    start_date: NaiveDate,
    end_date: NaiveDate,
}

impl From<&HolidayDto> for HolidayKey {
    fn from(holiday: &HolidayDto) -> Self {
        Self {
            kind: holiday.kind,
            start_date: holiday.start_date,
            end_date: holiday.end_date,
        }
    }
}

impl From<&SetHolidayDto> for HolidayKey {
    fn from(holiday: &SetHolidayDto) -> Self {
        Self {
            kind: holiday.kind,
            start_date: holiday.start_date,
            end_date: holiday.end_date,
        }
    }
}

impl From<DayOffDto> for HolidayDto {
    fn from(day_off: DayOffDto) -> Self {
        Self {
            kind: HolidayKind::School,
            start_date: day_off.start_date,
            end_date: day_off.end_date,
            name: LocalizedNameDto::untranslated(&day_off.name),
            added_by_group: true,
        }
    }
}

pub(super) fn first_day_of(year: i32) -> AppResult<NaiveDate> {
    NaiveDate::from_ymd_opt(year, 1, 1).ok_or_else(|| AppError::bad_request("Unknown year."))
}

pub(super) fn last_day_of(year: i32) -> AppResult<NaiveDate> {
    NaiveDate::from_ymd_opt(year, 12, 31).ok_or_else(|| AppError::bad_request("Unknown year."))
}

/// Refuses days that end before they start or are too far off to matter.
pub fn ensure_near_and_in_order(
    first: NaiveDate,
    last: NaiveDate,
    this_year: i32,
) -> AppResult<()> {
    let is_near = |date: NaiveDate| (date.year() - this_year).abs() <= HOLIDAY_YEARS_AROUND_NOW;
    if first > last {
        return Err(AppError::bad_request("The days end before they start."));
    }
    if !is_near(first) || !is_near(last) {
        return Err(AppError::bad_request("The days are too far from today."));
    }
    Ok(())
}

fn checked_name(dto: &SaveDayOffDto, this_year: i32) -> AppResult<DisplayName> {
    ensure_near_and_in_order(dto.start_date, dto.end_date, this_year)?;
    DisplayName::parse(&dto.name, DAY_OFF_NAME_MAX_CHARS, "name")
}

/// A region's holidays with whether the group has them off, each once and in
/// order, without those over before `today`.
fn region_holidays_from(
    today: NaiveDate,
    holidays: impl IntoIterator<Item = HolidayDto>,
    ignored: &[HolidayKey],
) -> Vec<RegionHolidayDto> {
    let mut listed: Vec<HolidayKey> = Vec::new();
    let mut upcoming: Vec<RegionHolidayDto> = Vec::new();
    for holiday in holidays {
        let key = HolidayKey::from(&holiday);
        // A run across the new year is listed in both years.
        if holiday.end_date < today || listed.contains(&key) {
            continue;
        }
        listed.push(key);
        upcoming.push(RegionHolidayDto {
            kind: holiday.kind,
            start_date: holiday.start_date,
            end_date: holiday.end_date,
            name: holiday.name,
            applies: !ignored.contains(&key),
        });
    }
    upcoming.sort_by_key(|holiday| (holiday.start_date, holiday.end_date));
    upcoming
}

async fn record_activity(
    db: &mut PgConnection,
    user_id: Uuid,
    kind: &str,
    meta: serde_json::Value,
) -> AppResult<()> {
    sqlx::query!(
        r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
        user_id,
        kind,
        meta
    )
    .execute(db)
    .await?;
    Ok(())
}

impl HolidayService {
    pub async fn days_off(&self, tenant_id: Uuid) -> AppResult<DaysOffDto> {
        let today = sqlx::query_scalar!(
            r#"SELECT (now() AT TIME ZONE time_zone)::date AS "today!" FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_one(&self.db)
        .await?;
        let next_year = today.year() + 1;

        let (added, ignored, holidays, holidays_next_year) = tokio::try_join!(
            self.added_days_off(tenant_id, today, last_day_of(next_year)?),
            self.ignored_holidays(tenant_id),
            self.region_holidays(tenant_id, today.year()),
            self.region_holidays(tenant_id, next_year),
        )?;

        Ok(DaysOffDto {
            added,
            holidays: region_holidays_from(
                today,
                holidays.into_iter().chain(holidays_next_year),
                &ignored,
            ),
        })
    }

    pub async fn add_day_off(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: &SaveDayOffDto,
    ) -> AppResult<DayOffDto> {
        let name = checked_name(dto, Utc::now().year())?;
        let mut tx = self.db.begin().await?;

        let day_off = sqlx::query_as!(
            DayOffDto,
            r#"INSERT INTO days_off (tenant_id, name, start_date, end_date)
               VALUES ($1, $2, $3, $4)
               RETURNING id, name, start_date, end_date"#,
            tenant_id,
            name.as_str(),
            dto.start_date,
            dto.end_date
        )
        .fetch_one(&mut *tx)
        .await?;

        record_activity(
            &mut tx,
            user_id,
            "schedule:day_off:create",
            json!({ "tenantId": tenant_id, "name": day_off.name }),
        )
        .await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(day_off)
    }

    pub async fn update_day_off(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        dto: &SaveDayOffDto,
    ) -> AppResult<()> {
        let name = checked_name(dto, Utc::now().year())?;
        let mut tx = self.db.begin().await?;

        let updated = sqlx::query!(
            r#"UPDATE days_off SET name = $3, start_date = $4, end_date = $5
               WHERE id = $1 AND tenant_id = $2"#,
            id,
            tenant_id,
            name.as_str(),
            dto.start_date,
            dto.end_date
        )
        .execute(&mut *tx)
        .await?;
        if updated.rows_affected() == 0 {
            return Err(AppError::not_found("Day off not found."));
        }

        record_activity(
            &mut tx,
            user_id,
            "schedule:day_off:update",
            json!({ "tenantId": tenant_id, "name": name.as_str() }),
        )
        .await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_day_off(&self, tenant_id: Uuid, user_id: Uuid, id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let name = sqlx::query_scalar!(
            r#"DELETE FROM days_off WHERE id = $1 AND tenant_id = $2 RETURNING name"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Day off not found."))?;

        record_activity(
            &mut tx,
            user_id,
            "schedule:day_off:delete",
            json!({ "tenantId": tenant_id, "name": name }),
        )
        .await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Turns a holiday of the group's region on or off. Only one the region
    /// has can be turned off, which bounds what a group can store.
    pub async fn set_holiday(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: &SetHolidayDto,
    ) -> AppResult<()> {
        let key = HolidayKey::from(dto);
        if !dto.applies {
            let is_known = (dto.start_date.year() - Utc::now().year()).abs()
                <= HOLIDAY_YEARS_AROUND_NOW
                && self
                    .region_holidays(tenant_id, dto.start_date.year())
                    .await?
                    .iter()
                    .any(|holiday| HolidayKey::from(holiday) == key);
            if !is_known {
                return Err(AppError::not_found("Holiday not found."));
            }
        }

        let mut tx = self.db.begin().await?;
        if dto.applies {
            sqlx::query!(
                r#"DELETE FROM ignored_holidays
                   WHERE tenant_id = $1 AND kind = $2 AND start_date = $3 AND end_date = $4"#,
                tenant_id,
                key.kind as HolidayKind,
                key.start_date,
                key.end_date
            )
            .execute(&mut *tx)
            .await?;
        } else {
            sqlx::query!(
                r#"INSERT INTO ignored_holidays (tenant_id, kind, start_date, end_date)
                   VALUES ($1, $2, $3, $4)
                   ON CONFLICT DO NOTHING"#,
                tenant_id,
                key.kind as HolidayKind,
                key.start_date,
                key.end_date
            )
            .execute(&mut *tx)
            .await?;
        }

        record_activity(
            &mut tx,
            user_id,
            if dto.applies {
                "schedule:holiday:turn_on"
            } else {
                "schedule:holiday:turn_off"
            },
            json!({
                "tenantId": tenant_id,
                "startDate": key.start_date,
                "endDate": key.end_date,
            }),
        )
        .await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The days off the group added that touch the days from `first` to
    /// `last`.
    pub(super) async fn added_days_off(
        &self,
        tenant_id: Uuid,
        first: NaiveDate,
        last: NaiveDate,
    ) -> AppResult<Vec<DayOffDto>> {
        Ok(sqlx::query_as!(
            DayOffDto,
            r#"SELECT id, name, start_date, end_date FROM days_off
               WHERE tenant_id = $1 AND end_date >= $2 AND start_date <= $3
               ORDER BY start_date, end_date, created_at"#,
            tenant_id,
            first,
            last
        )
        .fetch_all(&self.db)
        .await?)
    }

    pub(super) async fn ignored_holidays(&self, tenant_id: Uuid) -> AppResult<Vec<HolidayKey>> {
        Ok(sqlx::query_as!(
            HolidayKey,
            r#"SELECT kind AS "kind: HolidayKind", start_date, end_date
               FROM ignored_holidays WHERE tenant_id = $1"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn holiday(kind: HolidayKind, first: &str, last: &str) -> HolidayDto {
        HolidayDto {
            kind,
            start_date: date(first),
            end_date: date(last),
            name: LocalizedNameDto::untranslated("Holiday"),
            added_by_group: false,
        }
    }

    fn day_off(name: &str, first: &str, last: &str) -> SaveDayOffDto {
        SaveDayOffDto {
            name: name.to_owned(),
            start_date: date(first),
            end_date: date(last),
        }
    }

    #[test]
    fn a_day_off_has_a_name_and_days_in_order() {
        let single = day_off(" Study day ", "2026-12-23", "2026-12-23");
        assert_eq!(checked_name(&single, 2026).unwrap().as_str(), "Study day");
        assert!(checked_name(&day_off("Trip", "2026-12-23", "2027-01-08"), 2026).is_ok());

        assert!(checked_name(&day_off("  ", "2026-12-23", "2026-12-23"), 2026).is_err());
        assert!(checked_name(&day_off("Trip", "2026-12-23", "2026-12-22"), 2026).is_err());
        assert!(checked_name(&day_off("Trip", "2026-12-23", "2029-01-01"), 2026).is_err());
        assert!(checked_name(&day_off("Trip", "2023-12-23", "2026-12-23"), 2026).is_err());
    }

    #[test]
    fn a_region_lists_each_holiday_ahead_once_with_its_setting() {
        let winter = || holiday(HolidayKind::School, "2026-12-23", "2027-01-02");
        let christmas = holiday(HolidayKind::Public, "2026-12-25", "2026-12-25");
        let ignored = [HolidayKey::from(&christmas)];

        let listed = region_holidays_from(
            date("2026-12-24"),
            [
                holiday(HolidayKind::Public, "2026-10-03", "2026-10-03"),
                christmas,
                winter(),
                winter(),
                holiday(HolidayKind::Public, "2027-01-01", "2027-01-01"),
            ],
            &ignored,
        );

        let listed: Vec<_> = listed
            .iter()
            .map(|holiday| (holiday.start_date.to_string(), holiday.applies))
            .collect();
        assert_eq!(
            listed,
            [
                ("2026-12-23".to_owned(), true),
                ("2026-12-25".to_owned(), false),
                ("2027-01-01".to_owned(), true),
            ]
        );
    }

    #[test]
    fn a_holiday_of_another_kind_on_the_same_days_keeps_its_setting() {
        let public = holiday(HolidayKind::Public, "2026-12-25", "2026-12-25");
        let school = holiday(HolidayKind::School, "2026-12-25", "2026-12-25");

        assert_ne!(HolidayKey::from(&public), HolidayKey::from(&school));
    }
}
