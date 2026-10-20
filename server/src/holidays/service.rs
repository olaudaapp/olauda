use super::dto::{HolidayAreasDto, HolidayCountryDto, HolidayDto, HolidayRegionDto};
use crate::{
    common::open_holidays::{HolidayRegion, OpenHolidays, OpenHolidaysError},
    error::{AppError, AppResult, ErrorCode},
    state::AppState,
};
use sqlx::PgPool;
use uuid::Uuid;

pub struct HolidayService {
    db: PgPool,
    open_holidays: OpenHolidays,
}

impl From<OpenHolidaysError> for AppError {
    fn from(err: OpenHolidaysError) -> Self {
        match err {
            OpenHolidaysError::Unreachable(err) => {
                tracing::warn!("OpenHolidays could not be reached: {err}");
                Self::Upstream {
                    code: ErrorCode::HolidaysUnreachable,
                    message: "The holidays could not be loaded.",
                }
            }
            OpenHolidaysError::Database(err) => Self::Database(err),
        }
    }
}

impl HolidayService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            open_holidays: s.holidays.clone(),
        }
    }

    pub async fn countries(&self) -> AppResult<Vec<HolidayCountryDto>> {
        let countries = self.open_holidays.countries().await?;
        Ok(countries.iter().map(Into::into).collect())
    }

    pub async fn areas(&self, country: &str) -> AppResult<HolidayAreasDto> {
        self.ensure_known_country(country).await?;
        let areas = self.open_holidays.areas(country).await?;
        Ok(HolidayAreasDto {
            subdivisions: areas.subdivisions.iter().map(Into::into).collect(),
            groups: areas.groups.iter().map(Into::into).collect(),
        })
    }

    /// The region, once OpenHolidays confirms it knows each of its places.
    pub async fn check_region(&self, region: &HolidayRegionDto) -> AppResult<HolidayRegion> {
        self.ensure_known_country(&region.country).await?;
        self.open_holidays
            .areas(&region.country)
            .await?
            .region(
                &region.country,
                region.subdivision.as_deref(),
                region.group.as_deref(),
            )
            .ok_or_else(|| AppError::bad_request("Unknown holiday region."))
    }

    /// Unknown codes are refused before they reach OpenHolidays, which keeps
    /// what the server caches to the countries that exist.
    async fn ensure_known_country(&self, country: &str) -> AppResult<()> {
        let countries = self.open_holidays.countries().await?;
        if countries.iter().any(|c| c.code == country) {
            Ok(())
        } else {
            Err(AppError::bad_request("Unknown holiday country."))
        }
    }

    /// The holidays of the group's region touching the year; none while the
    /// group has not said where it is.
    pub async fn group_holidays(&self, tenant_id: Uuid, year: i32) -> AppResult<Vec<HolidayDto>> {
        let stored = sqlx::query!(
            r#"SELECT holiday_country, holiday_subdivision, holiday_group
               FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_one(&self.db)
        .await?;

        let Some(region) = HolidayRegion::from_stored(
            stored.holiday_country,
            stored.holiday_subdivision,
            stored.holiday_group,
        ) else {
            return Ok(Vec::new());
        };

        let holidays = self
            .open_holidays
            .holidays_of_year(region.country(), year)
            .await?;

        Ok(holidays
            .iter()
            .filter(|holiday| holiday.applies_to(&region))
            .map(|holiday| HolidayDto {
                kind: holiday.kind,
                start_date: holiday.start_date,
                end_date: holiday.end_date,
                name: (&holiday.name).into(),
            })
            .collect())
    }
}
