//! Which build of the native apps a session runs in, as the app names itself
//! with every token request.
//!
//! The apps hold no secret, so this is only their word: it is shown, and never
//! decides anything. What cannot be read is dropped rather than refused, since
//! no one should be signed out over it.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum AppPlatform {
    Ios,
    Android,
}

impl AppPlatform {
    fn parse(raw: &str) -> Option<Self> {
        match raw {
            "ios" => Some(Self::Ios),
            "android" => Some(Self::Android),
            _ => None,
        }
    }

    /// For the app versions that do not name their platform yet. The apps run
    /// on these two only, and every Android web view names Android.
    pub fn of_user_agent(user_agent: Option<&str>) -> Self {
        if user_agent.is_some_and(|ua| ua.contains("Android")) {
            Self::Android
        } else {
            Self::Ios
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AppBuild {
    pub platform: Option<AppPlatform>,
    pub version: Option<String>,
}

impl AppBuild {
    pub fn named(platform: Option<&str>, version: Option<&str>) -> Self {
        Self {
            platform: platform.and_then(AppPlatform::parse),
            version: version.and_then(parse_version),
        }
    }
}

/// `YYYY.MMDD.N`, as the apps are numbered. Written anew from its numbers, so
/// nothing else a client sends is ever stored.
fn parse_version(raw: &str) -> Option<String> {
    let numbers: Vec<u32> = raw
        .split('.')
        .map(str::parse)
        .collect::<Result<_, _>>()
        .ok()?;
    let [year, month_day, build] = numbers[..] else {
        return None;
    };
    Some(format!("{year}.{month_day}.{build}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_apps_send() {
        assert_eq!(
            AppBuild::named(Some("ios"), Some("2026.1227.5")),
            AppBuild {
                platform: Some(AppPlatform::Ios),
                version: Some("2026.1227.5".to_owned()),
            }
        );
        assert_eq!(
            AppBuild::named(Some("android"), None).platform,
            Some(AppPlatform::Android)
        );
    }

    #[test]
    fn drops_what_it_cannot_read() {
        for version in ["", "latest", "2026.1227", "2026.1227.5.1", "2026.1227.<b>"] {
            assert_eq!(
                AppBuild::named(Some("windows"), Some(version)),
                AppBuild::default(),
                "{version:?} was kept"
            );
        }
    }

    #[test]
    fn older_apps_are_told_apart_by_their_web_view() {
        const ANDROID: &str = "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36";
        const IPHONE: &str = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
        const IPAD: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";

        assert_eq!(
            AppPlatform::of_user_agent(Some(ANDROID)),
            AppPlatform::Android
        );
        assert_eq!(AppPlatform::of_user_agent(Some(IPHONE)), AppPlatform::Ios);
        assert_eq!(AppPlatform::of_user_agent(Some(IPAD)), AppPlatform::Ios);
    }
}
