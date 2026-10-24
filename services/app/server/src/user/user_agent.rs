//! What an app open came from, read from its request and stored with it.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum DeviceKind {
    Phone,
    Tablet,
    Desktop,
}

impl DeviceKind {
    pub const ALL: [Self; 3] = [Self::Phone, Self::Tablet, Self::Desktop];

    /// Best effort from the user agent. iPadOS Safari presents itself as a Mac,
    /// so only the touch screen the client reports tells an iPad apart from one.
    pub fn classify(user_agent: &str, touch_screen: bool) -> Self {
        let ua = user_agent.to_ascii_lowercase();
        let has = |token: &str| ua.contains(token);

        if has("ipad")
            || has("tablet")
            || has("kindle")
            || has("silk/")
            || (has("android") && !has("mobile"))
            || (has("macintosh") && touch_screen)
        {
            Self::Tablet
        } else if has("mobile") || has("iphone") || has("ipod") || has("phone") {
            Self::Phone
        } else {
            Self::Desktop
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum ClientPlatform {
    Web,
    Ios,
    Android,
}

impl ClientPlatform {
    pub const ALL: [Self; 3] = [Self::Web, Self::Ios, Self::Android];

    /// From the `X-Client-Platform` header the native apps send; the web app
    /// sends none.
    pub fn from_header(platform: Option<&str>) -> Self {
        match platform {
            Some("ios") => Self::Ios,
            Some("android") => Self::Android,
            _ => Self::Web,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum BrowserKind {
    Chrome,
    Safari,
    Firefox,
    Edge,
    SamsungInternet,
    Opera,
    Other,
}

impl BrowserKind {
    pub const ALL: [Self; 7] = [
        Self::Chrome,
        Self::Safari,
        Self::Firefox,
        Self::Edge,
        Self::SamsungInternet,
        Self::Opera,
        Self::Other,
    ];

    /// Best effort from the user agent. Chromium browsers name Chrome and every
    /// WebKit browser names Safari as well, so their own tokens are checked first.
    pub fn classify(user_agent: &str) -> Self {
        let ua = user_agent.to_ascii_lowercase();
        let has = |token: &str| ua.contains(token);

        if has("edg/") || has("edga/") || has("edgios/") {
            Self::Edge
        } else if has("samsungbrowser/") {
            Self::SamsungInternet
        } else if has("opr/") || has("opera") || has("opios/") {
            Self::Opera
        } else if has("firefox/") || has("fxios/") {
            Self::Firefox
        } else if has("chrome/") || has("crios/") || has("chromium/") {
            Self::Chrome
        } else if has("safari/") {
            Self::Safari
        } else {
            Self::Other
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const IPHONE: &str = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const IPHONE_CHROME: &str = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1";
    const ANDROID_PHONE: &str = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
    const ANDROID_TABLET: &str = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
    const SAMSUNG: &str = "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36";
    const IPAD_LEGACY: &str = "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1";
    const MAC_SAFARI: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    const WINDOWS_CHROME: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
    const WINDOWS_EDGE: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
    const WINDOWS_OPERA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0";
    const LINUX_FIREFOX: &str =
        "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

    #[test]
    fn recognises_phones() {
        assert_eq!(DeviceKind::classify(IPHONE, true), DeviceKind::Phone);
        assert_eq!(DeviceKind::classify(ANDROID_PHONE, true), DeviceKind::Phone);
    }

    #[test]
    fn recognises_tablets() {
        assert_eq!(
            DeviceKind::classify(ANDROID_TABLET, true),
            DeviceKind::Tablet
        );
        assert_eq!(DeviceKind::classify(IPAD_LEGACY, true), DeviceKind::Tablet);
    }

    #[test]
    fn tells_an_ipad_from_a_mac_by_its_touch_screen() {
        assert_eq!(DeviceKind::classify(MAC_SAFARI, true), DeviceKind::Tablet);
        assert_eq!(DeviceKind::classify(MAC_SAFARI, false), DeviceKind::Desktop);
    }

    #[test]
    fn falls_back_to_desktop() {
        assert_eq!(
            DeviceKind::classify(WINDOWS_CHROME, true),
            DeviceKind::Desktop
        );
        assert_eq!(DeviceKind::classify("unknown", false), DeviceKind::Desktop);
    }

    #[test]
    fn takes_the_platform_the_native_apps_name() {
        assert_eq!(
            ClientPlatform::from_header(Some("ios")),
            ClientPlatform::Ios
        );
        assert_eq!(
            ClientPlatform::from_header(Some("android")),
            ClientPlatform::Android
        );
        assert_eq!(ClientPlatform::from_header(None), ClientPlatform::Web);
        assert_eq!(
            ClientPlatform::from_header(Some("web")),
            ClientPlatform::Web
        );
    }

    #[test]
    fn names_the_browser_before_the_engine_it_mimics() {
        assert_eq!(BrowserKind::classify(WINDOWS_EDGE), BrowserKind::Edge);
        assert_eq!(BrowserKind::classify(WINDOWS_OPERA), BrowserKind::Opera);
        assert_eq!(BrowserKind::classify(SAMSUNG), BrowserKind::SamsungInternet);
        assert_eq!(BrowserKind::classify(IPHONE_CHROME), BrowserKind::Chrome);
    }

    #[test]
    fn recognises_the_common_browsers() {
        assert_eq!(BrowserKind::classify(WINDOWS_CHROME), BrowserKind::Chrome);
        assert_eq!(BrowserKind::classify(ANDROID_PHONE), BrowserKind::Chrome);
        assert_eq!(BrowserKind::classify(IPHONE), BrowserKind::Safari);
        assert_eq!(BrowserKind::classify(MAC_SAFARI), BrowserKind::Safari);
        assert_eq!(BrowserKind::classify(LINUX_FIREFOX), BrowserKind::Firefox);
        assert_eq!(BrowserKind::classify("unknown"), BrowserKind::Other);
    }
}
