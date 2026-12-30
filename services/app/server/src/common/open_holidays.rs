//! Client for the OpenHolidays API (openholidaysapi.org), which publishes the
//! public and school holidays of a few dozen countries, down to their states,
//! cantons and towns. What it publishes rarely changes, so its answers are
//! kept and shared by every group that needs them, see `kept`.

mod kept;

use chrono::NaiveDate;
use kept::{Ask, KeptAnswers};
use reqwest::Client;
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use sqlx::PgPool;
use std::sync::Arc;

/// A name in each language the app speaks. OpenHolidays names many places
/// only in their own languages, which then stand in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocalizedName {
    pub de: String,
    pub en: String,
    pub es: String,
    pub fr: String,
    pub tr: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Country {
    pub code: String,
    pub name: LocalizedName,
}

/// A state, canton, district or town, with the places inside it.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subdivision {
    pub code: String,
    pub name: LocalizedName,
    /// What kind of place it is, such as a canton or a town.
    pub category: Option<LocalizedName>,
    /// The codes of the groups whose holidays can apply here.
    pub groups: Vec<String>,
    pub children: Vec<Subdivision>,
}

/// Schools that share holidays: those of a region across subdivisions, such
/// as a Dutch region or a Belgian language community, or those of one type
/// within a subdivision, such as the vocational schools of a canton.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HolidayGroup {
    pub code: String,
    pub name: LocalizedName,
}

/// Everything a country's holidays can be narrowed down to.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Areas {
    pub subdivisions: Vec<Subdivision>,
    pub groups: Vec<HolidayGroup>,
}

/// Where a group's school is, checked against what OpenHolidays knows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HolidayRegion {
    country: String,
    subdivision: Option<String>,
    group: Option<String>,
}

impl HolidayRegion {
    /// Only checked regions are ever stored, so stored ones are trusted.
    pub fn from_stored(
        country: Option<String>,
        subdivision: Option<String>,
        group: Option<String>,
    ) -> Option<Self> {
        Some(Self {
            country: country?,
            subdivision,
            group,
        })
    }

    pub fn country(&self) -> &str {
        &self.country
    }

    pub fn subdivision(&self) -> Option<&str> {
        self.subdivision.as_deref()
    }

    pub fn group(&self) -> Option<&str> {
        self.group.as_deref()
    }

    /// The code of the most exact place known, such as `DE-BE`.
    pub fn place(&self) -> &str {
        self.subdivision().unwrap_or(&self.country)
    }
}

impl Areas {
    /// The region, if the country has its subdivision and group. A group from
    /// elsewhere in the country is left out: older apps offer every group for
    /// every subdivision.
    pub fn region(
        &self,
        country: &str,
        subdivision: Option<&str>,
        group: Option<&str>,
    ) -> Option<HolidayRegion> {
        let place = match subdivision {
            Some(code) => Some(find_subdivision(&self.subdivisions, code)?),
            None => None,
        };
        if group.is_some_and(|code| self.groups.iter().all(|g| g.code != code)) {
            return None;
        }
        let group = group.filter(|&code| place.is_none_or(|place| place.has_group(code)));
        Some(HolidayRegion {
            country: country.to_owned(),
            subdivision: subdivision.map(str::to_owned),
            group: group.map(str::to_owned),
        })
    }

    /// The groups whose holidays reach the region: the one picked, or every
    /// group of its subdivision while none is picked or the picked one is
    /// from elsewhere.
    pub fn groups_of<'a>(&'a self, region: &'a HolidayRegion) -> Vec<&'a str> {
        let place = region
            .subdivision()
            .and_then(|code| find_subdivision(&self.subdivisions, code));
        match (region.group(), place) {
            (Some(group), None) => vec![group],
            (Some(group), Some(place)) if place.has_group(group) => vec![group],
            (_, Some(place)) => place.groups.iter().map(String::as_str).collect(),
            (None, None) => Vec::new(),
        }
    }
}

impl Subdivision {
    fn has_group(&self, code: &str) -> bool {
        self.groups.iter().any(|group| group == code)
    }
}

fn find_subdivision<'a>(subdivisions: &'a [Subdivision], code: &str) -> Option<&'a Subdivision> {
    subdivisions.iter().find_map(|subdivision| {
        if subdivision.code == code {
            Some(subdivision)
        } else {
            find_subdivision(&subdivision.children, code)
        }
    })
}

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, utoipa::ToSchema,
)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum HolidayKind {
    Public,
    School,
}

/// A day or run of days without school somewhere in a country, both dates
/// included, with where it applies.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Holiday {
    pub kind: HolidayKind,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub name: LocalizedName,
    /// Applies to the whole country, whatever subdivisions it lists.
    pub nationwide: bool,
    /// Off for one town only, such as Augsburg's Friedensfest.
    pub local: bool,
    pub subdivisions: Vec<String>,
    pub groups: Vec<String>,
}

impl Holiday {
    /// Whether the holiday reaches the region with these groups, see
    /// `Areas::groups_of`. One for a subdivision applies to the places inside
    /// it too; one for places inside the region applies to all of it, unless
    /// it is a single town's. One for groups applies only to them.
    pub fn applies_to(&self, region: &HolidayRegion, groups: &[&str]) -> bool {
        if self.nationwide || (self.subdivisions.is_empty() && self.groups.is_empty()) {
            return true;
        }
        let in_subdivision = region.subdivision().is_some_and(|own| {
            self.subdivisions
                .iter()
                .any(|code| is_within(own, code) || (!self.local && is_within(code, own)))
        });
        if self.groups.is_empty() {
            return in_subdivision;
        }
        // OpenHolidays lists the places of only one of the groups that share a
        // holiday, so then the places say nothing about the others.
        let places_narrow_it = self.groups.len() == 1
            && !self.subdivisions.is_empty()
            && region.subdivision().is_some();
        self.groups.iter().any(|g| groups.contains(&g.as_str()))
            && (in_subdivision || !places_narrow_it)
    }
}

/// The codes of places extend those of what they lie in: `CH-AG-ZZ` is in
/// `CH-AG`, and that in `CH`.
pub fn is_within(code: &str, area: &str) -> bool {
    code.strip_prefix(area)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('-'))
}

#[derive(Deserialize)]
struct ApiText {
    language: String,
    text: String,
}

fn localized(names: &[ApiText]) -> Option<LocalizedName> {
    let in_language = |language: &str| {
        names
            .iter()
            .find(|name| name.language.eq_ignore_ascii_case(language))
    };
    let first = names.first()?;
    let en = in_language("EN").unwrap_or(first);
    let de = in_language("DE").unwrap_or(en);
    let es = in_language("ES").unwrap_or(en);
    let fr = in_language("FR").unwrap_or(en);
    let tr = in_language("TR").unwrap_or(en);
    Some(LocalizedName {
        de: de.text.clone(),
        en: en.text.clone(),
        es: es.text.clone(),
        fr: fr.text.clone(),
        tr: tr.text.clone(),
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApiCountry {
    iso_code: String,
    name: Vec<ApiText>,
}

#[derive(Deserialize)]
struct ApiSubdivision {
    code: String,
    name: Vec<ApiText>,
    #[serde(default)]
    category: Vec<ApiText>,
    #[serde(default)]
    children: Vec<ApiSubdivision>,
}

impl ApiSubdivision {
    /// A place no group names has the groups of the place around it.
    fn into_subdivision(self, all: &[ApiGroup], around: &[String]) -> Option<Subdivision> {
        let mut groups: Vec<String> = all
            .iter()
            .filter(|group| group.reaches(&self.code))
            .map(|group| group.code.clone())
            .collect();
        if groups.is_empty() {
            groups = around.to_vec();
        }
        Some(Subdivision {
            name: localized(&self.name)?,
            category: localized(&self.category),
            code: self.code,
            children: self
                .children
                .into_iter()
                .filter_map(|child| child.into_subdivision(all, &groups))
                .collect(),
            groups,
        })
    }
}

#[derive(Deserialize)]
struct ApiGroup {
    code: String,
    name: Vec<ApiText>,
    #[serde(default)]
    subdivisions: Vec<ApiCode>,
}

impl ApiGroup {
    /// Whether the group has schools in the place. One that lists no places
    /// is the whole country's.
    fn reaches(&self, place: &str) -> bool {
        self.subdivisions.is_empty()
            || self
                .subdivisions
                .iter()
                .any(|listed| is_within(&listed.code, place))
    }
}

fn areas_from(subdivisions: Vec<ApiSubdivision>, groups: Vec<ApiGroup>) -> Areas {
    Areas {
        subdivisions: subdivisions
            .into_iter()
            .filter_map(|s| s.into_subdivision(&groups, &[]))
            .collect(),
        groups: groups
            .into_iter()
            .filter_map(|g| {
                Some(HolidayGroup {
                    name: localized(&g.name)?,
                    code: g.code,
                })
            })
            .collect(),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApiHoliday {
    #[serde(rename = "type")]
    kind: ApiHolidayType,
    start_date: NaiveDate,
    end_date: NaiveDate,
    name: Vec<ApiText>,
    #[serde(default)]
    nationwide: bool,
    regional_scope: RegionalScope,
    temporal_scope: TemporalScope,
    #[serde(default)]
    subdivisions: Vec<ApiCode>,
    #[serde(default)]
    groups: Vec<ApiCode>,
}

/// Besides holidays, the school calendar also marks days that are school days
/// after all, such as the first one back.
#[derive(Deserialize)]
enum ApiHolidayType {
    Public,
    School,
    #[serde(other)]
    Other,
}

#[derive(Deserialize, PartialEq)]
enum RegionalScope {
    Local,
    #[serde(other)]
    Wider,
}

/// A half day off still has lessons in the morning.
#[derive(Deserialize, PartialEq)]
enum TemporalScope {
    FullDay,
    #[serde(other)]
    Partial,
}

#[derive(Deserialize)]
struct ApiCode {
    code: String,
}

/// The full days without school a country's calendars list.
fn days_off(api: Vec<ApiHoliday>) -> Vec<Holiday> {
    api.into_iter()
        .filter(|h| h.temporal_scope == TemporalScope::FullDay)
        .filter_map(|h| {
            let kind = match h.kind {
                ApiHolidayType::Public => HolidayKind::Public,
                ApiHolidayType::School => HolidayKind::School,
                ApiHolidayType::Other => return None,
            };
            Some(Holiday {
                kind,
                start_date: h.start_date,
                end_date: h.end_date,
                name: localized(&h.name)?,
                nationwide: h.nationwide,
                local: h.regional_scope == RegionalScope::Local,
                subdivisions: h.subdivisions.into_iter().map(|s| s.code).collect(),
                groups: h.groups.into_iter().map(|g| g.code).collect(),
            })
        })
        .collect()
}

/// Why OpenHolidays could not answer: it was unreachable, or what it answered
/// before could not be read back.
#[derive(Debug, thiserror::Error)]
pub enum OpenHolidaysError {
    #[error(transparent)]
    Unreachable(#[from] reqwest::Error),
    #[error(transparent)]
    Database(#[from] sqlx::Error),
}

#[derive(Clone)]
pub struct OpenHolidays(Arc<Inner>);

struct Inner {
    http: Client,
    api_url: String,
    db: PgPool,
    countries: KeptAnswers<Vec<Country>>,
    areas: KeptAnswers<Areas>,
    holidays: KeptAnswers<Vec<Holiday>>,
}

#[derive(Clone)]
struct CountriesAsk;

impl Ask for CountriesAsk {
    type Answer = Vec<Country>;

    fn key(&self) -> String {
        "countries".to_owned()
    }

    fn kept(client: &OpenHolidays) -> &KeptAnswers<Self::Answer> {
        &client.0.countries
    }

    async fn fetch(&self, client: &OpenHolidays) -> Result<Self::Answer, reqwest::Error> {
        let api: Vec<ApiCountry> = client.get("Countries", &[]).await?;
        Ok(api
            .into_iter()
            .filter_map(|c| {
                Some(Country {
                    name: localized(&c.name)?,
                    code: c.iso_code,
                })
            })
            .collect())
    }
}

#[derive(Clone)]
struct AreasAsk {
    country: String,
}

impl Ask for AreasAsk {
    type Answer = Areas;

    fn key(&self) -> String {
        format!("areas:{}", self.country)
    }

    fn kept(client: &OpenHolidays) -> &KeptAnswers<Self::Answer> {
        &client.0.areas
    }

    async fn fetch(&self, client: &OpenHolidays) -> Result<Self::Answer, reqwest::Error> {
        let query = [("countryIsoCode", self.country.clone())];
        let (subdivisions, groups) = tokio::try_join!(
            client.get::<Vec<ApiSubdivision>>("Subdivisions", &query),
            client.get::<Vec<ApiGroup>>("Groups", &query),
        )?;
        Ok(areas_from(subdivisions, groups))
    }
}

#[derive(Clone)]
struct HolidaysAsk {
    country: String,
    year: i32,
}

impl Ask for HolidaysAsk {
    type Answer = Vec<Holiday>;

    fn key(&self) -> String {
        format!("holidays:{}:{}", self.country, self.year)
    }

    fn kept(client: &OpenHolidays) -> &KeptAnswers<Self::Answer> {
        &client.0.holidays
    }

    async fn fetch(&self, client: &OpenHolidays) -> Result<Self::Answer, reqwest::Error> {
        let year = self.year;
        let query = [
            ("countryIsoCode", self.country.clone()),
            ("validFrom", format!("{year}-01-01")),
            ("validTo", format!("{year}-12-31")),
        ];
        let (public, school) = tokio::try_join!(
            client.get::<Vec<ApiHoliday>>("PublicHolidays", &query),
            client.get::<Vec<ApiHoliday>>("SchoolHolidays", &query),
        )?;
        Ok(days_off(public.into_iter().chain(school).collect()))
    }
}

impl OpenHolidays {
    pub fn new(http: Client, api_url: &str, db: PgPool) -> Self {
        Self(Arc::new(Inner {
            http,
            api_url: api_url.to_owned(),
            db,
            countries: KeptAnswers::new(),
            areas: KeptAnswers::new(),
            holidays: KeptAnswers::new(),
        }))
    }

    pub async fn countries(&self) -> Result<Arc<Vec<Country>>, OpenHolidaysError> {
        self.answer(CountriesAsk).await
    }

    /// The country's subdivisions and groups. Callers check the country
    /// against `countries` first, which bounds what is kept.
    pub async fn areas(&self, country: &str) -> Result<Arc<Areas>, OpenHolidaysError> {
        self.answer(AreasAsk {
            country: country.to_owned(),
        })
        .await
    }

    /// Every holiday of the country that touches the year, including runs
    /// that begin in the one before or end in the one after. Callers check
    /// the country and bound the year, which bounds what is kept.
    pub async fn holidays_of_year(
        &self,
        country: &str,
        year: i32,
    ) -> Result<Arc<Vec<Holiday>>, OpenHolidaysError> {
        self.answer(HolidaysAsk {
            country: country.to_owned(),
            year,
        })
        .await
    }

    async fn get<T: DeserializeOwned>(
        &self,
        endpoint: &str,
        query: &[(&str, String)],
    ) -> Result<T, reqwest::Error> {
        self.0
            .http
            .get(format!("{}/{endpoint}", self.0.api_url))
            .query(query)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(json: &str) -> Vec<Holiday> {
        days_off(serde_json::from_str(json).unwrap())
    }

    fn name(text: &str) -> LocalizedName {
        LocalizedName {
            de: text.to_owned(),
            en: text.to_owned(),
            es: text.to_owned(),
            fr: text.to_owned(),
            tr: text.to_owned(),
        }
    }

    fn region(subdivision: Option<&str>, group: Option<&str>) -> HolidayRegion {
        HolidayRegion {
            country: "XX".to_owned(),
            subdivision: subdivision.map(str::to_owned),
            group: group.map(str::to_owned),
        }
    }

    fn holiday(subdivisions: &[&str], groups: &[&str], local: bool) -> Holiday {
        Holiday {
            kind: HolidayKind::School,
            start_date: NaiveDate::from_ymd_opt(2026, 11, 2).unwrap(),
            end_date: NaiveDate::from_ymd_opt(2026, 11, 6).unwrap(),
            name: name("Herbstferien"),
            nationwide: false,
            local,
            subdivisions: subdivisions.iter().map(|&s| s.to_owned()).collect(),
            groups: groups.iter().map(|&g| g.to_owned()).collect(),
        }
    }

    #[test]
    fn keeps_full_days_off_with_their_names() {
        let holidays = parse(
            r#"[
                {"type":"School","startDate":"2026-11-02","endDate":"2026-11-06",
                 "name":[{"language":"DE","text":"Herbstferien"},{"language":"EN","text":"Autumn Holidays"}],
                 "regionalScope":"Regional","temporalScope":"FullDay","nationwide":false,
                 "subdivisions":[{"code":"DE-BY","shortName":"BY"}]},
                {"type":"Public","startDate":"2026-11-01","endDate":"2026-11-01",
                 "name":[{"language":"FR","text":"Toussaint"}],
                 "regionalScope":"National","temporalScope":"FullDay","nationwide":true},
                {"type":"Public","startDate":"2026-12-24","endDate":"2026-12-24",
                 "name":[{"language":"DE","text":"Heiligabend"}],
                 "regionalScope":"National","temporalScope":"HalfDay","nationwide":true},
                {"type":"BackToSchool","startDate":"2026-09-15","endDate":"2026-09-15",
                 "name":[{"language":"DE","text":"Schulbeginn"}],
                 "regionalScope":"Regional","temporalScope":"FullDay"}
            ]"#,
        );

        assert_eq!(holidays.len(), 2);
        assert_eq!(holidays[0].subdivisions, ["DE-BY"]);
        assert_eq!(holidays[0].name.en, "Autumn Holidays");
        assert_eq!(holidays[0].name.es, "Autumn Holidays");
        assert_eq!(holidays[0].name.fr, "Autumn Holidays");
        assert_eq!(holidays[0].name.tr, "Autumn Holidays");
        assert_eq!(holidays[1].name, name("Toussaint"));
    }

    #[test]
    fn localized_names_pick_each_supported_language_or_fall_back_to_english() {
        let holidays = parse(
            r#"[
                {"type":"Public","startDate":"2026-01-01","endDate":"2026-01-01",
                 "name":[
                    {"language":"DE","text":"Neujahr"},
                    {"language":"EN","text":"New Year's Day"},
                    {"language":"ES","text":"Año Nuevo"},
                    {"language":"FR","text":"Jour de l'an"},
                    {"language":"TR","text":"Yılbaşı"}
                 ],
                 "regionalScope":"National","temporalScope":"FullDay","nationwide":true}
            ]"#,
        );

        assert_eq!(
            holidays[0].name,
            LocalizedName {
                de: "Neujahr".to_owned(),
                en: "New Year's Day".to_owned(),
                es: "Año Nuevo".to_owned(),
                fr: "Jour de l'an".to_owned(),
                tr: "Yılbaşı".to_owned(),
            }
        );
    }

    #[test]
    fn a_subdivisions_holiday_reaches_the_places_inside_it() {
        let bavaria = holiday(&["DE-BY"], &[], false);
        assert!(bavaria.applies_to(&region(Some("DE-BY"), None), &[]));
        assert!(bavaria.applies_to(&region(Some("DE-BY-AU"), None), &[]));
        assert!(!bavaria.applies_to(&region(Some("DE-BE"), None), &[]));
        assert!(!bavaria.applies_to(&region(Some("DE-BYX"), None), &[]));
        assert!(!bavaria.applies_to(&region(None, None), &[]));
    }

    #[test]
    fn a_holiday_inside_the_region_reaches_it_unless_one_towns() {
        let district = holiday(&["CH-AG-ZZ"], &[], false);
        assert!(district.applies_to(&region(Some("CH-AG"), None), &[]));
        assert!(!district.applies_to(&region(Some("CH-ZH"), None), &[]));

        let augsburg = holiday(&["DE-BY-AU"], &[], true);
        assert!(!augsburg.applies_to(&region(Some("DE-BY"), None), &[]));
        assert!(augsburg.applies_to(&region(Some("DE-BY-AU"), None), &[]));
    }

    /// How OpenHolidays lists Germany's school types and the Dutch regions.
    fn areas_with_groups() -> Areas {
        areas_from(
            serde_json::from_str(
                r#"[
                    {"code":"DE-BE","name":[{"language":"DE","text":"Berlin"}]},
                    {"code":"DE-MV","name":[{"language":"DE","text":"Mecklenburg-Vorpommern"}]},
                    {"code":"NL-LI","name":[{"language":"NL","text":"Limburg"}]},
                    {"code":"NL-UT","name":[{"language":"NL","text":"Utrecht"}],"children":[
                        {"code":"NL-UT-UT","name":[{"language":"NL","text":"Utrecht"}]},
                        {"code":"NL-UT-EE","name":[{"language":"NL","text":"Eemnes"}]},
                        {"code":"NL-UT-XX","name":[{"language":"NL","text":"Unlisted"}]}
                    ]}
                ]"#,
            )
            .unwrap(),
            serde_json::from_str(
                r#"[
                    {"code":"DE-MV-ABS","name":[{"language":"DE","text":"Allgemeinbildende Schulen"}],
                     "subdivisions":[{"code":"DE-MV"}]},
                    {"code":"DE-MV-BBS","name":[{"language":"DE","text":"Berufliche Schulen"}],
                     "subdivisions":[{"code":"DE-MV"}]},
                    {"code":"NL-MI","name":[{"language":"NL","text":"Midden"}],
                     "subdivisions":[{"code":"NL-UT"},{"code":"NL-UT-UT"}]},
                    {"code":"NL-NO","name":[{"language":"NL","text":"Noord"}],
                     "subdivisions":[{"code":"NL-UT"},{"code":"NL-UT-EE"}]},
                    {"code":"NL-ZU","name":[{"language":"NL","text":"Zuid"}],
                     "subdivisions":[{"code":"NL-LI"}]}
                ]"#,
            )
            .unwrap(),
        )
    }

    fn reaches(holiday: &Holiday, subdivision: Option<&str>, group: Option<&str>) -> bool {
        let region = region(subdivision, group);
        holiday.applies_to(&region, &areas_with_groups().groups_of(&region))
    }

    #[test]
    fn a_school_types_holiday_stays_in_its_own_subdivision() {
        let general = holiday(&["DE-MV"], &["DE-MV-ABS"], false);
        let vocational = holiday(&["DE-MV"], &["DE-MV-BBS"], false);
        let berlin = holiday(&["DE-BE"], &[], false);

        assert!(!reaches(&general, Some("DE-BE"), Some("DE-MV-ABS")));
        assert!(reaches(&berlin, Some("DE-BE"), Some("DE-MV-ABS")));

        assert!(reaches(&general, Some("DE-MV"), Some("DE-MV-ABS")));
        assert!(!reaches(&vocational, Some("DE-MV"), Some("DE-MV-ABS")));
        assert!(reaches(&vocational, Some("DE-MV"), None));
    }

    #[test]
    fn a_place_has_only_its_own_groups_holidays() {
        let central = holiday(&["NL-UT", "NL-UT-UT"], &["NL-MI"], false);
        let north = holiday(&["NL-UT", "NL-UT-EE"], &["NL-NO"], false);

        assert!(reaches(&central, Some("NL-UT-UT"), None));
        assert!(!reaches(&north, Some("NL-UT-UT"), None));
        assert!(reaches(&north, Some("NL-UT"), None));
        assert!(!reaches(&north, Some("NL-UT"), Some("NL-MI")));
        assert!(reaches(&central, None, Some("NL-MI")));
        assert!(reaches(&north, Some("NL-UT-XX"), None));
    }

    #[test]
    fn a_holiday_groups_share_reaches_each_of_them() {
        let christmas = holiday(&["NL-UT", "NL-UT-EE"], &["NL-NO", "NL-ZU"], false);
        assert!(reaches(&christmas, Some("NL-LI"), None));
        assert!(reaches(&christmas, Some("NL-LI"), Some("NL-ZU")));
        assert!(!reaches(&christmas, Some("NL-UT-UT"), None));
    }

    #[test]
    fn a_districts_holiday_stays_there_within_its_group() {
        let moesa = holiday(&["CH-GR-MS"], &["CH-GR-VS"], false);
        let groups = ["CH-GR-VS"];
        assert!(moesa.applies_to(&region(Some("CH-GR-MS"), Some("CH-GR-VS")), &groups));
        assert!(!moesa.applies_to(&region(Some("CH-GR-ML"), Some("CH-GR-VS")), &groups));
    }

    #[test]
    fn a_region_leaves_out_a_group_from_elsewhere() {
        let areas = areas_with_groups();
        let group_of = |subdivision, group| {
            areas
                .region("DE", subdivision, Some(group))
                .map(|region| region.group().map(str::to_owned))
        };
        assert_eq!(group_of(Some("DE-BE"), "DE-MV-ABS"), Some(None));
        assert_eq!(
            group_of(Some("DE-MV"), "DE-MV-ABS"),
            Some(Some("DE-MV-ABS".to_owned()))
        );
        assert_eq!(group_of(None, "NL-MI"), Some(Some("NL-MI".to_owned())));
    }

    #[test]
    fn a_holiday_listing_no_place_reaches_the_whole_country() {
        assert!(holiday(&[], &[], false).applies_to(&region(None, None), &[]));
    }

    #[test]
    fn a_region_names_only_places_its_country_has() {
        let areas = Areas {
            subdivisions: vec![Subdivision {
                code: "CH-AG".to_owned(),
                name: name("Aargau"),
                category: Some(name("Kanton")),
                groups: Vec::new(),
                children: vec![Subdivision {
                    code: "CH-AG-ZZ".to_owned(),
                    name: name("Zurzach"),
                    category: None,
                    groups: Vec::new(),
                    children: Vec::new(),
                }],
            }],
            groups: Vec::new(),
        };

        assert!(areas.region("CH", Some("CH-AG-ZZ"), None).is_some());
        assert!(areas.region("CH", None, None).is_some());
        assert!(areas.region("CH", Some("CH-ZH"), None).is_none());
        assert!(areas.region("CH", None, Some("CH-X")).is_none());
    }
}
