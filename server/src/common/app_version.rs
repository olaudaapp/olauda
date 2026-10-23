//! Which native app versions the API still serves.
//!
//! The API is not versioned: there is one API, and changes to it stay
//! compatible with every app version still in use. Once an app version is
//! too old to keep up, it is turned away as a whole with `426 Upgrade
//! Required` and [`ErrorCode::ClientOutdated`], and the app asks its user to
//! update instead of failing request by request. The web app always runs the
//! latest version and sends no version.

use crate::{
    config::MinAppVersions,
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{
    extract::{Request, State},
    http::HeaderMap,
    middleware::Next,
    response::Response,
};
use serde::{Deserialize, Serialize};
use std::{fmt, str::FromStr};
use utoipa::ToSchema;

pub const PLATFORM_HEADER: &str = "x-client-platform";
pub const VERSION_HEADER: &str = "x-client-version";

/// `major.minor.patch`, as the stores number releases.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct AppVersion {
    major: u32,
    minor: u32,
    patch: u32,
}

impl FromStr for AppVersion {
    type Err = ();

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let mut parts = raw.trim().split('.').map(str::parse::<u32>);
        let mut next = || parts.next().ok_or(()).and_then(|part| part.map_err(|_| ()));
        let version = Self {
            major: next()?,
            minor: next()?,
            patch: next()?,
        };
        if parts.next().is_some() {
            return Err(());
        }
        Ok(version)
    }
}

impl fmt::Display for AppVersion {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}

impl Serialize for AppVersion {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum ClientPlatform {
    Ios,
    Android,
}

impl FromStr for ClientPlatform {
    type Err = ();

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        match raw {
            "ios" => Ok(Self::Ios),
            "android" => Ok(Self::Android),
            _ => Err(()),
        }
    }
}

impl MinAppVersions {
    pub const fn for_platform(&self, platform: ClientPlatform) -> Option<AppVersion> {
        match platform {
            ClientPlatform::Ios => self.ios,
            ClientPlatform::Android => self.android,
        }
    }

    /// Whether a request with these headers comes from an app version the
    /// API still serves. A request without a platform is the web app; a
    /// native one whose version cannot be read is as old as it gets.
    pub fn admits(&self, headers: &HeaderMap) -> bool {
        let header = |name: &str| headers.get(name).and_then(|v| v.to_str().ok());

        let Some(platform) = header(PLATFORM_HEADER).and_then(|p| p.parse().ok()) else {
            return true;
        };
        let Some(minimum) = self.for_platform(platform) else {
            return true;
        };

        header(VERSION_HEADER)
            .and_then(|v| v.parse::<AppVersion>().ok())
            .is_some_and(|version| version >= minimum)
    }
}

/// Turns away native app versions older than the configured minimum.
/// `/app-config` stays open to them, so they can tell why.
pub async fn require_supported_client(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> AppResult<Response> {
    if state.config.min_app_versions.admits(request.headers()) {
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

    fn minimums() -> MinAppVersions {
        MinAppVersions {
            ios: Some("1.4.0".parse().unwrap()),
            android: None,
        }
    }

    #[test]
    fn versions_compare_by_number_not_text() {
        let older: AppVersion = "1.9.0".parse().unwrap();
        let newer: AppVersion = "1.10.0".parse().unwrap();
        assert!(older < newer);
        assert_eq!(newer.to_string(), "1.10.0");
    }

    #[test]
    fn only_three_numbers_are_a_version() {
        assert!("1.4".parse::<AppVersion>().is_err());
        assert!("1.4.0.1".parse::<AppVersion>().is_err());
        assert!("1.4.x".parse::<AppVersion>().is_err());
        assert!(" 1.4.0 ".parse::<AppVersion>().is_ok());
    }

    #[test]
    fn an_app_below_its_platforms_minimum_is_refused() {
        let minimums = minimums();
        assert!(!minimums.admits(&headers(Some("ios"), Some("1.3.9"))));
        assert!(minimums.admits(&headers(Some("ios"), Some("1.4.0"))));
        assert!(minimums.admits(&headers(Some("ios"), Some("2.0.0"))));
    }

    #[test]
    fn a_native_app_without_a_readable_version_is_refused() {
        assert!(!minimums().admits(&headers(Some("ios"), None)));
        assert!(!minimums().admits(&headers(Some("ios"), Some("latest"))));
    }

    #[test]
    fn the_web_app_and_platforms_without_a_minimum_pass() {
        assert!(minimums().admits(&headers(None, None)));
        assert!(minimums().admits(&headers(Some("android"), Some("0.1.0"))));
        assert!(minimums().admits(&headers(Some("windows"), None)));
    }
}
