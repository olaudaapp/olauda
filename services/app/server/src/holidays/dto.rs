use crate::common::{
    locale::Locale,
    open_holidays::{
        Country, HolidayGroup, HolidayKind, HolidayRegion, LocalizedName, Subdivision,
    },
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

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
    /// A name someone typed, which reads the same in every language.
    pub fn untranslated(name: &str) -> Self {
        Self {
            de: name.to_owned(),
            en: name.to_owned(),
            es: name.to_owned(),
            fr: name.to_owned(),
            tr: name.to_owned(),
        }
    }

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

/// Where a group's school is, as in `HolidayRegionDto`. Without a country, it
/// is taken to be where Olauda started.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SchoolRulesQuery {
    pub country: Option<String>,
    pub subdivision: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct HolidaysQuery {
    pub year: i32,
}

/// A day or run of days the group has no school on, both dates included. It
/// may begin in the year before the one asked for or end after it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HolidayDto {
    /// A day off the group added is `school`: apps from before groups could
    /// add any know no other kind.
    pub kind: HolidayKind,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub name: LocalizedNameDto,
    /// The group added the day off itself, rather than its region having it.
    pub added_by_group: bool,
}

impl HolidayDto {
    pub fn covers(&self, date: NaiveDate) -> bool {
        self.start_date <= date && date <= self.end_date
    }
}

/// What a group's days off are made of, from today to the end of next year.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DaysOffDto {
    pub added: Vec<DayOffDto>,
    /// Every holiday of the group's region, those it turned off included.
    pub holidays: Vec<RegionHolidayDto>,
}

/// A day or run of days off the group added, both dates included.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DayOffDto {
    pub id: Uuid,
    pub name: String,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
}

/// A holiday of the group's region, named by its kind and days.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RegionHolidayDto {
    pub kind: HolidayKind,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub name: LocalizedNameDto,
    /// Whether the group has it off. While turned off, its lessons take place.
    pub applies: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaveDayOffDto {
    pub name: String,
    pub start_date: NaiveDate,
    /// The same as `startDate` for a single day.
    pub end_date: NaiveDate,
}

/// Turns a holiday of the group's region on or off.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetHolidayDto {
    pub kind: HolidayKind,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub applies: bool,
}
