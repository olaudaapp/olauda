//! Which native app versions the API still serves.
//!
//! The API is not versioned: there is one API, and changes to it stay
//! compatible with every app version still in use. An app version is
//! numbered by the day it was built (`YYYY.MMDD.N`, see
//! `services/app/client/scripts/bump-version.mjs`).
//!
//! Superadmins set the oldest version of each platform the API serves, once a
//! newer one is live in that platform's store (`access_controls`, managed on
//! the admin's access page). An older version is turned away as a whole with
//! `426 Upgrade Required` and
//! [`ErrorCode::ClientOutdated`](crate::error::ErrorCode::ClientOutdated), and
//! the app asks its user to update instead of failing request by request.
//! Without a minimum every version is served: nothing is turned away by the
//! calendar alone, so a store review that takes longer than planned never
//! locks anyone out. The web app always runs the latest version and sends no
//! version.
//!
//! The newest version this API was built with is never turned away, so a
//! minimum set for a newer build (before a rollback, for instance) cannot lock
//! out the apps this API knows.

use crate::{
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{
    extract::{Request, State},
    http::HeaderMap,
    middleware::Next,
    response::Response,
};
use chrono::NaiveDate;
use serde::{Deserialize, Deserializer, Serialize, de};
use std::{
    fmt,
    str::FromStr,
    sync::{Arc, LazyLock, PoisonError, RwLock},
};

pub const PLATFORM_HEADER: &str = "x-client-platform";
pub const VERSION_HEADER: &str = "x-client-version";

/// The app's `package.json`, whose version is the newest one built when this
/// API was built.
const APP_PACKAGE_JSON: &str = include_str!("../../../client/package.json");

static NEWEST: LazyLock<Option<AppVersion>> = LazyLock::new(|| {
    #[derive(Deserialize)]
    struct Package {
        version: String,
    }
    serde_json::from_str::<Package>(APP_PACKAGE_JSON)
        .ok()
        .and_then(|package| package.version.parse().ok())
});

/// The newest app version this API was built with.
pub fn newest() -> Option<AppVersion> {
    *NEWEST
}

/// `YYYY.MMDD.N`: the day the version was built and the how-manieth build
/// of that day it is. Three numbers, as the stores require.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct AppVersion {
    year: u32,
    month_day: u32,
    build: u32,
}

/// Why a version cannot be a platform's minimum.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MinimumProblem {
    /// The number names no day, such as one from before versions were
    /// numbered by date.
    Undated,
    /// No such app exists yet: this API was built with an older newest
    /// version, so the minimum would turn away every app there is.
    NotBuiltYet,
}

impl AppVersion {
    /// The day the version was built; `None` for a number that names no day.
    fn built_on(self) -> Option<NaiveDate> {
        NaiveDate::from_ymd_opt(
            i32::try_from(self.year).ok()?,
            self.month_day / 100,
            self.month_day % 100,
        )
    }

    /// Whether this version may be stored as a platform's minimum, given the
    /// newest version this API was built with.
    pub fn check_as_minimum(self, newest: Option<Self>) -> Result<(), MinimumProblem> {
        if self.built_on().is_none() {
            return Err(MinimumProblem::Undated);
        }
        if newest.is_some_and(|newest| self > newest) {
            return Err(MinimumProblem::NotBuiltYet);
        }
        Ok(())
    }
}

impl FromStr for AppVersion {
    type Err = ();

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let mut parts = raw.trim().split('.').map(str::parse::<u32>);
        let mut next = || parts.next().ok_or(()).and_then(|part| part.map_err(|_| ()));
        let version = Self {
            year: next()?,
            month_day: next()?,
            build: next()?,
        };
        if parts.next().is_some() {
            return Err(());
        }
        Ok(version)
    }
}

impl fmt::Display for AppVersion {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}.{}.{}", self.year, self.month_day, self.build)
    }
}

impl Serialize for AppVersion {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for AppVersion {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let raw = String::deserialize(deserializer)?;
        raw.parse()
            .map_err(|()| de::Error::custom("expected a version of three numbers, YYYY.MMDD.N"))
    }
}

/// The native apps, which name themselves in [`PLATFORM_HEADER`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NativePlatform {
    Ios,
    Android,
}

impl NativePlatform {
    /// The platform a request names; `None` for the web app and anything
    /// unknown.
    pub fn of(headers: &HeaderMap) -> Option<Self> {
        match headers.get(PLATFORM_HEADER)?.to_str().ok()? {
            "ios" => Some(Self::Ios),
            "android" => Some(Self::Android),
            _ => None,
        }
    }
}

/// The oldest version of each platform's app the API serves, as stored. A
/// platform without one is served in every version.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct MinimumAppVersions {
    pub ios: Option<AppVersion>,
    pub android: Option<AppVersion>,
}

impl MinimumAppVersions {
    /// The oldest version served on `platform`: the stored minimum, but never
    /// above the newest version this API was built with.
    fn in_effect(self, platform: NativePlatform, newest: Option<AppVersion>) -> Option<AppVersion> {
        let stored = match platform {
            NativePlatform::Ios => self.ios,
            NativePlatform::Android => self.android,
        }?;
        Some(newest.map_or(stored, |newest| stored.min(newest)))
    }
}

/// The minimums in effect, kept in memory: every request of a native app is
/// checked against them, so reading them must cost no database round trip.
/// They are loaded when the API starts and replaced whenever a superadmin
/// changes them (`access_control::service`). The API runs as one instance;
/// a second one would have to follow those changes as well.
#[derive(Debug, Clone, Default)]
pub struct AppVersionGate(Arc<RwLock<MinimumAppVersions>>);

impl AppVersionGate {
    pub fn set(&self, minimums: MinimumAppVersions) {
        // The value is a plain copy, so a writer that panicked cannot have
        // left it half written.
        *self.0.write().unwrap_or_else(PoisonError::into_inner) = minimums;
    }

    fn minimums(&self) -> MinimumAppVersions {
        *self.0.read().unwrap_or_else(PoisonError::into_inner)
    }

    /// The oldest version served on `platform` now; `None` serves every
    /// version.
    pub fn minimum_for(&self, platform: NativePlatform) -> Option<AppVersion> {
        self.minimums().in_effect(platform, newest())
    }
}

/// Whether a request with these headers comes from an app version the API
/// still serves. A request without a known platform is the web app. A native
/// one whose version cannot be read is as old as it gets, which matters only
/// once its platform has a minimum.
fn admits(headers: &HeaderMap, minimums: MinimumAppVersions, newest: Option<AppVersion>) -> bool {
    let Some(platform) = NativePlatform::of(headers) else {
        return true;
    };
    let Some(minimum) = minimums.in_effect(platform, newest) else {
        return true;
    };

    headers
        .get(VERSION_HEADER)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<AppVersion>().ok())
        .is_some_and(|version| version >= minimum)
}

/// Turns away native app versions older than their platform's minimum.
/// `/app-config` stays open to them, so they can tell why.
pub async fn require_supported_client(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> AppResult<Response> {
    if admits(request.headers(), state.app_versions.minimums(), newest()) {
        Ok(next.run(request).await)
    } else {
        Err(AppError::ClientOutdated)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn headers(platform: Option<&'static str>, version: Option<&'static str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        if let Some(platform) = platform {
            headers.insert(PLATFORM_HEADER, HeaderValue::from_static(platform));
        }
        if let Some(version) = version {
            headers.insert(VERSION_HEADER, HeaderValue::from_static(version));
        }
        headers
    }

    fn version(raw: &str) -> AppVersion {
        raw.parse().unwrap()
    }

    fn ios_from(raw: &str) -> MinimumAppVersions {
        MinimumAppVersions {
            ios: Some(version(raw)),
            android: None,
        }
    }

    const NEWEST_BUILT: &str = "2026.1219.1";

    #[test]
    fn the_app_s_own_version_is_one() {
        let newest =
            newest().expect("services/app/client/package.json holds a YYYY.MMDD.N version");
        assert!(newest.built_on().is_some());
    }

    #[test]
    fn versions_compare_by_number_not_text() {
        assert!(version("2026.930.0") < version("2026.1001.0"));
        assert!(version("2026.1024.9") < version("2026.1024.10"));
        assert!(version("2026.1231.5") < version("2027.101.0"));
        assert_eq!(version("2026.1024.10").to_string(), "2026.1024.10");
    }

    #[test]
    fn only_three_numbers_are_a_version() {
        assert!("2026.1024".parse::<AppVersion>().is_err());
        assert!("2026.1024.0.1".parse::<AppVersion>().is_err());
        assert!("2026.1024.x".parse::<AppVersion>().is_err());
        assert!(" 2026.1024.0 ".parse::<AppVersion>().is_ok());
    }

    #[test]
    fn versions_read_from_json_as_text() {
        let parsed: AppVersion = serde_json::from_str(r#""2026.1219.01""#).unwrap();
        assert_eq!(parsed, version("2026.1219.1"));
        assert_eq!(serde_json::to_string(&parsed).unwrap(), r#""2026.1219.1""#);
        assert!(serde_json::from_str::<AppVersion>(r#""latest""#).is_err());
    }

    #[test]
    fn without_a_minimum_every_version_is_served() {
        let newest = Some(version(NEWEST_BUILT));
        let none = MinimumAppVersions::default();
        assert!(admits(
            &headers(Some("ios"), Some("2020.101.0")),
            none,
            newest
        ));
        assert!(admits(
            &headers(Some("android"), Some("latest")),
            none,
            newest
        ));
        assert!(admits(&headers(Some("ios"), None), none, newest));
    }

    #[test]
    fn a_minimum_turns_away_older_versions_of_its_platform_only() {
        let newest = Some(version(NEWEST_BUILT));
        let minimums = ios_from("2026.1201.2");
        assert!(admits(
            &headers(Some("ios"), Some("2026.1201.2")),
            minimums,
            newest
        ));
        assert!(admits(
            &headers(Some("ios"), Some("2026.1205.0")),
            minimums,
            newest
        ));
        assert!(!admits(
            &headers(Some("ios"), Some("2026.1201.1")),
            minimums,
            newest
        ));
        assert!(admits(
            &headers(Some("android"), Some("2026.1101.0")),
            minimums,
            newest
        ));
    }

    #[test]
    fn under_a_minimum_an_unreadable_version_is_too_old() {
        let newest = Some(version(NEWEST_BUILT));
        let minimums = ios_from("2026.1201.0");
        assert!(!admits(&headers(Some("ios"), None), minimums, newest));
        assert!(!admits(
            &headers(Some("ios"), Some("latest")),
            minimums,
            newest
        ));
    }

    #[test]
    fn the_newest_version_built_is_served_whatever_the_minimum() {
        let newest = Some(version("2026.1201.0"));
        let minimums = ios_from("2026.1219.1");
        assert!(admits(
            &headers(Some("ios"), Some("2026.1201.0")),
            minimums,
            newest
        ));
        assert!(!admits(
            &headers(Some("ios"), Some("2026.1130.9")),
            minimums,
            newest
        ));
        assert_eq!(
            minimums.in_effect(NativePlatform::Ios, newest),
            Some(version("2026.1201.0"))
        );
    }

    #[test]
    fn the_web_app_and_unknown_platforms_pass() {
        let newest = Some(version(NEWEST_BUILT));
        let minimums = MinimumAppVersions {
            ios: Some(version(NEWEST_BUILT)),
            android: Some(version(NEWEST_BUILT)),
        };
        assert!(admits(&headers(None, None), minimums, newest));
        assert!(admits(&headers(Some("windows"), None), minimums, newest));
    }

    #[test]
    fn a_minimum_names_a_day_and_an_app_that_exists() {
        let newest = Some(version(NEWEST_BUILT));
        assert_eq!(version("2026.1201.3").check_as_minimum(newest), Ok(()));
        assert_eq!(version(NEWEST_BUILT).check_as_minimum(newest), Ok(()));
        assert_eq!(
            version("1.0.0").check_as_minimum(newest),
            Err(MinimumProblem::Undated)
        );
        assert_eq!(
            version("2026.1332.0").check_as_minimum(newest),
            Err(MinimumProblem::Undated)
        );
        assert_eq!(
            version("2026.1219.2").check_as_minimum(newest),
            Err(MinimumProblem::NotBuiltYet)
        );
    }

    #[test]
    fn the_gate_serves_what_was_set_last() {
        let gate = AppVersionGate::default();
        assert_eq!(gate.minimum_for(NativePlatform::Ios), None);

        let oldest = version("2026.101.0");
        gate.set(MinimumAppVersions {
            ios: None,
            android: Some(oldest),
        });
        assert_eq!(gate.minimum_for(NativePlatform::Ios), None);
        assert_eq!(gate.minimum_for(NativePlatform::Android), Some(oldest));
    }
}
