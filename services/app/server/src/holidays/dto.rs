use crate::common::{
    locale::Locale,
    open_holidays::{
        Country, HolidayGroup, HolidayKind, HolidayRegion, LocalizedName, Subdivision,
    },
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

/// A name in each language the app speaks; a place without one keeps its own.
#[derive(Debug, Serialize, ToSchema)]
pub struct LocalizedNameDto {
    pub de: String,
    pub en: String,
    pub es: String,
    pub fr: String,
    pub tr: String,
}

impl LocalizedNameDto {
    pub fn in_locale(&self, locale: Locale) -> &str {
        match locale {
            Locale::De => &self.de,
            Locale::En => &self.en,
            Locale::Es => &self.es,
            Locale::Fr => &self.fr,
            Locale::Tr => &self.tr,
        }
    }
}

impl From<&LocalizedName> for LocalizedNameDto {
    fn from(name: &LocalizedName) -> Self {
        Self {
            de: name.de.clone(),
            en: name.en.clone(),
            es: name.es.clone(),
            fr: name.fr.clone(),
            tr: name.tr.clone(),
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
pub struct HolidayCountryDto {
    /// ISO 3166-1 alpha-2.
    pub code: String,
    pub name: LocalizedNameDto,
}

impl From<&Country> for HolidayCountryDto {
    fn from(country: &Country) -> Self {
        Self {
            code: country.code.clone(),
            name: (&country.name).into(),
        }
    }
}

/// A state, canton, district or town, with the places inside it.
#[derive(Debug, Serialize, ToSchema)]
pub struct HolidaySubdivisionDto {
    pub code: String,
    pub name: LocalizedNameDto,
    /// What kind of place it is, such as a canton or a town.
    pub category: Option<LocalizedNameDto>,
    /// The codes of the country's groups that have schools here.
    pub groups: Vec<String>,
    #[schema(no_recursion)]
    pub children: Vec<HolidaySubdivisionDto>,
}

impl From<&Subdivision> for HolidaySubdivisionDto {
    fn from(subdivision: &Subdivision) -> Self {
        Self {
            code: subdivision.code.clone(),
            name: (&subdivision.name).into(),
            category: subdivision.category.as_ref().map(Into::into),
            groups: subdivision.groups.clone(),
            children: subdivision.children.iter().map(Into::into).collect(),
        }
    }
}

/// Schools sharing holidays: a region's across subdivisions, such as a Dutch
/// one, or those of one type within a subdivision.
#[derive(Debug, Serialize, ToSchema)]
pub struct HolidayGroupDto {
    pub code: String,
    pub name: LocalizedNameDto,
}

impl From<&HolidayGroup> for HolidayGroupDto {
    fn from(group: &HolidayGroup) -> Self {
        Self {
            code: group.code.clone(),
            name: (&group.name).into(),
        }
    }
}

/// What a country's holidays can be narrowed down to; either may be empty.
#[derive(Debug, Serialize, ToSchema)]
pub struct HolidayAreasDto {
    pub subdivisions: Vec<HolidaySubdivisionDto>,
    pub groups: Vec<HolidayGroupDto>,
}

/// Where a group's school is. A country alone keeps only its nationwide
/// holidays; a subdivision and a group, each from that country, narrow it down.
#[derive(Debug, Clone, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HolidayRegionDto {
    pub country: String,
    pub subdivision: Option<String>,
    pub group: Option<String>,
}

/// The holiday region inferred from the caller's location; `None` when
/// GeoIP is unavailable or the country is not in OpenHolidays.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DetectedHolidayRegionDto {
    pub region: Option<HolidayRegionDto>,
}

impl From<&HolidayRegion> for HolidayRegionDto {
    fn from(region: &HolidayRegion) -> Self {
        Self {
            country: region.country().to_owned(),
            subdivision: region.subdivision().map(str::to_owned),
            group: region.group().map(str::to_owned),
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct HolidaysQuery {
    pub year: i32,
}

/// A day or run of days without school in the group's region, both dates
/// included. It may begin in the year before the one asked for or end after it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HolidayDto {
    pub kind: HolidayKind,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub name: LocalizedNameDto,
}
