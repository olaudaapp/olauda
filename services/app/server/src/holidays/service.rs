use super::{
    days_off::{HolidayKey, first_day_of, last_day_of},
    dto::{
        DetectedHolidayRegionDto, HolidayAreasDto, HolidayCountryDto, HolidayDto, HolidayRegionDto,
    },
};
use crate::{
    common::{
        geoip::{GeoIpClient, GeoIpLocation},
        open_holidays::{Areas, HolidayRegion, OpenHolidays, OpenHolidaysError, Subdivision},
    },
    error::{AppError, AppResult, ErrorCode},
    state::AppState,
};
use chrono::{Datelike, NaiveDate};
use sqlx::PgPool;
use std::net::IpAddr;
use uuid::Uuid;

pub struct HolidayService {
    pub(super) db: PgPool,
    open_holidays: OpenHolidays,
    geoip: GeoIpClient,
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
            geoip: s.geoip.clone(),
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

    /// Best-effort holiday region for `ip`, checked against OpenHolidays so
    /// clients only receive valid choices. Returns `None` on any lookup error.
    pub async fn detect_region(&self, ip: Option<IpAddr>) -> DetectedHolidayRegionDto {
        let Some(ip) = ip else {
            return DetectedHolidayRegionDto { region: None };
        };
        let Some(location) = self.geoip.lookup(ip).await else {
            return DetectedHolidayRegionDto { region: None };
        };
        let Some(country_code) = location
            .country_code
            .as_deref()
            .map(str::trim)
            .filter(|c| !c.is_empty())
        else {
            return DetectedHolidayRegionDto { region: None };
        };

        let Ok(countries) = self.open_holidays.countries().await else {
            return DetectedHolidayRegionDto { region: None };
        };
        let Some(country) = countries
            .iter()
            .find(|c| c.code.eq_ignore_ascii_case(country_code))
        else {
            return DetectedHolidayRegionDto { region: None };
        };

        let subdivision = match self.open_holidays.areas(&country.code).await {
            Ok(areas) => match_geoip_subdivision(&country.code, &areas, &location),
            Err(_) => None,
        };

        DetectedHolidayRegionDto {
            region: Some(HolidayRegionDto {
                country: country.code.clone(),
                subdivision,
                group: None,
            }),
        }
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

    /// The group's days off touching the year. The ones it added come first,
    /// so its own name for a day goes ahead of a holiday's.
    pub async fn group_holidays(&self, tenant_id: Uuid, year: i32) -> AppResult<Vec<HolidayDto>> {
        let (added, ignored, holidays) = tokio::try_join!(
            self.added_days_off(tenant_id, first_day_of(year)?, last_day_of(year)?),
            self.ignored_holidays(tenant_id),
            self.region_holidays(tenant_id, year),
        )?;

        Ok(added
            .into_iter()
            .map(HolidayDto::from)
            .chain(
                holidays
                    .into_iter()
                    .filter(|holiday| !ignored.contains(&HolidayKey::from(holiday))),
            )
            .collect())
    }

    /// The group's days off touching the days from `first` to `last`, in order.
    pub async fn group_holidays_between(
        &self,
        tenant_id: Uuid,
        first: NaiveDate,
        last: NaiveDate,
    ) -> AppResult<Vec<HolidayDto>> {
        let mut found: Vec<HolidayDto> = Vec::new();
        for year in first.year()..=last.year() {
            for holiday in self.group_holidays(tenant_id, year).await? {
                // A run across the new year is listed in both years.
                let listed = found.iter().any(|known| {
                    known.start_date == holiday.start_date
                        && known.end_date == holiday.end_date
                        && known.kind == holiday.kind
                });
                if !listed && holiday.start_date <= last && first <= holiday.end_date {
                    found.push(holiday);
                }
            }
        }
        found.sort_by_key(|holiday| (holiday.start_date, holiday.end_date));
        Ok(found)
    }

    /// The holidays of the group's region touching the year, those it turned
    /// off included; none while the group has not said where it is.
    pub(super) async fn region_holidays(
        &self,
        tenant_id: Uuid,
        year: i32,
    ) -> AppResult<Vec<HolidayDto>> {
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

        let (areas, holidays) = tokio::try_join!(
            self.open_holidays.areas(region.country()),
            self.open_holidays.holidays_of_year(region.country(), year),
        )?;
        let groups = areas.groups_of(&region);

        Ok(holidays
            .iter()
            .filter(|holiday| holiday.applies_to(&region, &groups))
            .map(|holiday| HolidayDto {
                kind: holiday.kind,
                start_date: holiday.start_date,
                end_date: holiday.end_date,
                name: (&holiday.name).into(),
                added_by_group: false,
            })
            .collect())
    }
}

/// Finds the deepest OpenHolidays subdivision matching a GeoIP response.
fn match_geoip_subdivision(
    country: &str,
    areas: &Areas,
    location: &GeoIpLocation,
) -> Option<String> {
    if areas.subdivisions.is_empty() {
        return None;
    }

    // Try deepest ISO 3166-2 prefix first (e.g. `DE-BY-AU`, then `DE-BY`).
    let mut matched: Option<&Subdivision> = None;
    for depth in (1..=location.subdivisions.len()).rev() {
        let candidate = format!("{country}-{}", location.subdivisions[..depth].join("-"));
        if let Some(sub) = find_subdivision_by_code(&areas.subdivisions, &candidate) {
            matched = Some(sub);
            break;
        }
    }

    // Fall back to matching the primary subdivision name when MaxMind's ISO
    // code differs from OpenHolidays' coding.
    if matched.is_none()
        && let Some(name) = location
            .subdivision
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
    {
        matched = find_subdivision_by_name(&areas.subdivisions, name);
    }

    let sub = matched?;

    // Narrow down to a matching child town/district if the city names one.
    if !sub.children.is_empty()
        && let Some(city) = location
            .city
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        && let Some(child) = find_subdivision_by_name(&sub.children, city)
    {
        return Some(child.code.clone());
    }

    Some(sub.code.clone())
}

fn find_subdivision_by_code<'a>(
    subdivisions: &'a [Subdivision],
    code: &str,
) -> Option<&'a Subdivision> {
    for sub in subdivisions {
        if sub.code.eq_ignore_ascii_case(code) {
            return Some(sub);
        }
        if let Some(found) = find_subdivision_by_code(&sub.children, code) {
            return Some(found);
        }
    }
    None
}

fn find_subdivision_by_name<'a>(
    subdivisions: &'a [Subdivision],
    name: &str,
) -> Option<&'a Subdivision> {
    let target = name.to_lowercase();
    for sub in subdivisions {
        if sub.name.en.to_lowercase() == target || sub.name.de.to_lowercase() == target {
            return Some(sub);
        }
        if let Some(found) = find_subdivision_by_name(&sub.children, name) {
            return Some(found);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::open_holidays::LocalizedName;

    fn loc_name(de: &str, en: &str) -> LocalizedName {
        LocalizedName {
            de: de.to_owned(),
            en: en.to_owned(),
            es: en.to_owned(),
            fr: en.to_owned(),
            tr: en.to_owned(),
        }
    }

    fn german_areas() -> Areas {
        Areas {
            subdivisions: vec![
                Subdivision {
                    code: "DE-NW".to_owned(),
                    name: loc_name("Nordrhein-Westfalen", "North Rhine-Westphalia"),
                    category: None,
                    groups: Vec::new(),
                    children: Vec::new(),
                },
                Subdivision {
                    code: "DE-BY".to_owned(),
                    name: loc_name("Bayern", "Bavaria"),
                    category: None,
                    groups: Vec::new(),
                    children: vec![Subdivision {
                        code: "DE-BY-AU".to_owned(),
                        name: loc_name("Augsburg", "Augsburg"),
                        category: None,
                        groups: Vec::new(),
                        children: Vec::new(),
                    }],
                },
            ],
            groups: Vec::new(),
        }
    }

    #[test]
    fn matches_subdivision_by_iso_code_and_narrows_by_city() {
        let areas = german_areas();

        let nrw = GeoIpLocation {
            country_code: Some("DE".to_owned()),
            subdivision: Some("North Rhine-Westphalia".to_owned()),
            subdivisions: vec!["NW".to_owned()],
            city: Some("Cologne".to_owned()),
            is_local: false,
        };
        assert_eq!(
            match_geoip_subdivision("DE", &areas, &nrw).as_deref(),
            Some("DE-NW")
        );

        let augsburg = GeoIpLocation {
            country_code: Some("DE".to_owned()),
            subdivision: Some("Bavaria".to_owned()),
            subdivisions: vec!["BY".to_owned()],
            city: Some("Augsburg".to_owned()),
            is_local: false,
        };
        assert_eq!(
            match_geoip_subdivision("DE", &areas, &augsburg).as_deref(),
            Some("DE-BY-AU")
        );
    }

    #[test]
    fn falls_back_to_subdivision_name_when_iso_code_is_missing() {
        let areas = german_areas();

        let bavaria = GeoIpLocation {
            country_code: Some("DE".to_owned()),
            subdivision: Some("Bavaria".to_owned()),
            subdivisions: Vec::new(),
            city: Some("Munich".to_owned()),
            is_local: false,
        };
        assert_eq!(
            match_geoip_subdivision("DE", &areas, &bavaria).as_deref(),
            Some("DE-BY")
        );
    }
}
