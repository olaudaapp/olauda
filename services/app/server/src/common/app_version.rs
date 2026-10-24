//! Which native app versions the API still serves.
//!
//! The API is not versioned: there is one API, and changes to it stay
//! compatible with every app version still in use. An app version is
//! numbered by the day it was built (`YYYY.MMDD.N`, see
//! `services/app/client/scripts/bump-version.mjs`), so its age can be read off its
//! number. Once a version is more than [`MAX_AGE_DAYS`] old, it is turned
//! away as a whole with `426 Upgrade Required` and
//! [`ErrorCode::ClientOutdated`](crate::error::ErrorCode::ClientOutdated),
//! and the app asks its user to update instead of failing request by
//! request. The web app always runs the latest version and sends no version.
//!
//! The newest version this API was built with is never turned away, so a
//! pause between releases cannot lock everyone out.

use crate::error::{AppError, AppResult};
use axum::{extract::Request, http::HeaderMap, middleware::Next, response::Response};
use chrono::{Datelike, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::{fmt, str::FromStr, sync::LazyLock};

pub const PLATFORM_HEADER: &str = "x-client-platform";
pub const VERSION_HEADER: &str = "x-client-version";

/// How old a native app may get before it has to be updated.
pub const MAX_AGE_DAYS: u64 = 30;

/// The app's `package.json`, whose version is the newest one released when
/// this API was built.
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

/// `YYYY.MMDD.N`: the day the version was built and the how-manieth build
/// of that day it is. Three numbers, as the stores require.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct AppVersion {
    year: u32,
    month_day: u32,
    build: u32,
}

impl AppVersion {
    /// The first version that could have been built on `day`.
    fn first_of(day: NaiveDate) -> Self {
        Self {
            year: day.year().unsigned_abs(),
            month_day: day.month() * 100 + day.day(),
            build: 0,
        }
    }

    /// The day the version was built; `None` for a number that names no day,
    /// such as one from before versions were numbered by date.
    #[cfg(test)]
    fn built_on(self) -> Option<NaiveDate> {
        NaiveDate::from_ymd_opt(
            i32::try_from(self.year).ok()?,
            self.month_day / 100,
            self.month_day % 100,
        )
    }

    /// Whether the API still serves this version on `today`.
    fn is_supported(self, newest: Option<Self>, today: NaiveDate) -> bool {
        newest.is_some_and(|newest| self >= newest) || self >= Self::minimum(newest, today)
    }

    /// The oldest version served on `today`.
    fn minimum(newest: Option<Self>, today: NaiveDate) -> Self {
        let oldest_day = today
            .checked_sub_days(Days::new(MAX_AGE_DAYS))
            .unwrap_or(NaiveDate::MIN);
        let by_age = Self::first_of(oldest_day);
        newest.map_or(by_age, |newest| newest.min(by_age))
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

/// The oldest native app version the API serves today.
pub fn minimum_supported() -> AppVersion {
    AppVersion::minimum(*NEWEST, Utc::now().date_naive())
}

/// Whether a request with these headers comes from an app version the API
/// still serves. A request without a platform is the web app; a native one
/// whose version cannot be read is as old as it gets.
fn admits(headers: &HeaderMap, newest: Option<AppVersion>, today: NaiveDate) -> bool {
    let header = |name: &str| headers.get(name).and_then(|v| v.to_str().ok());

    if header(PLATFORM_HEADER).is_none_or(|platform| !matches!(platform, "ios" | "android")) {
        return true;
    }

    header(VERSION_HEADER)
        .and_then(|v| v.parse::<AppVersion>().ok())
        .is_some_and(|version| version.is_supported(newest, today))
}

/// Turns away native app versions older than [`MAX_AGE_DAYS`].
/// `/app-config` stays open to them, so they can tell why.
pub async fn require_supported_client(request: Request, next: Next) -> AppResult<Response> {
    if admits(request.headers(), *NEWEST, Utc::now().date_naive()) {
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

    fn day(raw: &str) -> NaiveDate {
        raw.parse().unwrap()
    }

    fn version(raw: &str) -> AppVersion {
        raw.parse().unwrap()
    }

    const TODAY: &str = "2026-10-24";

    #[test]
    fn the_app_s_own_version_is_one() {
        let newest = NEWEST.expect("services/app/client/package.json holds a YYYY.MMDD.N version");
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
    fn a_version_is_served_for_thirty_days() {
        let today = day(TODAY);
        let newest = Some(version("2026.1024.0"));
        assert!(version("2026.924.0").is_supported(newest, today));
        assert!(!version("2026.923.3").is_supported(newest, today));
    }

    #[test]
    fn the_newest_version_is_served_however_old() {
        let today = day(TODAY);
        let newest = Some(version("2026.801.2"));
        assert!(version("2026.801.2").is_supported(newest, today));
        assert!(!version("2026.801.1").is_supported(newest, today));
        assert_eq!(AppVersion::minimum(newest, today), version("2026.801.2"));
    }

    #[test]
    fn a_version_from_before_dates_is_too_old() {
        let today = day(TODAY);
        assert!(!version("1.0.0").is_supported(Some(version("2026.1020.0")), today));
        assert_eq!(version("1.0.0").built_on(), None);
    }

    #[test]
    fn the_minimum_is_the_first_version_of_the_oldest_day_served() {
        assert_eq!(
            AppVersion::minimum(Some(version("2026.1024.1")), day(TODAY)),
            version("2026.924.0")
        );
    }

    #[test]
    fn a_native_app_without_a_readable_version_is_refused() {
        let today = day(TODAY);
        assert!(!admits(&headers(Some("ios"), None), None, today));
        assert!(!admits(
            &headers(Some("android"), Some("latest")),
            None,
            today
        ));
        assert!(admits(
            &headers(Some("ios"), Some("2026.1020.0")),
            None,
            today
        ));
    }

    #[test]
    fn the_web_app_and_unknown_platforms_pass() {
        let today = day(TODAY);
        assert!(admits(&headers(None, None), None, today));
        assert!(admits(&headers(Some("windows"), None), None, today));
    }
}
