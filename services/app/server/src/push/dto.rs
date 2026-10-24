use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

/// The push service that reaches the device: Apple's for the iOS app, in its
/// sandbox for builds signed for development, or Google's for the Android
/// app.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[sqlx(type_name = "text", rename_all = "kebab-case")]
pub enum PushService {
    Apns,
    ApnsSandbox,
    Fcm,
}

/// Which build of the native app runs on the device. Apple addresses each by
/// its own app id.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum NativeApp {
    Store,
    Debug,
}

impl NativeApp {
    /// The app id, which APNs takes as the topic of a notification.
    pub const fn bundle_id(self) -> &'static str {
        match self {
            Self::Store => "com.olauda.app",
            Self::Debug => "com.olauda.app.debug",
        }
    }
}

/// Where this app receives its notifications and the key they are encrypted
/// to. The private half of the key stays on the device.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RegisterPushDeviceDto {
    pub service: PushService,
    pub app: NativeApp,
    /// The address the push service gave the app on this device.
    pub token: String,
    /// The device's P-256 public key, uncompressed, in unpadded base64url.
    pub public_key: String,
    /// The 16 bytes the device shares with the API for its notifications
    /// (RFC 8291), in unpadded base64url.
    pub auth_secret: String,
}

/// What a notification opens when it is tapped. Sent to the device inside the
/// encrypted notification, never through the API's responses.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PushTarget {
    /// The group's announcements.
    #[serde(rename_all = "camelCase")]
    Announcement { group_id: Uuid },
    /// The group's schedule on the day the changed lesson now takes place.
    #[serde(rename_all = "camelCase")]
    ScheduleChange { group_id: Uuid, date: NaiveDate },
}

/// The plaintext of a notification, as the apps read it after decrypting it.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PushPayload<'a> {
    pub title: &'a str,
    pub body: &'a str,
    /// A later notification with the same tag replaces this one on the
    /// device.
    pub tag: &'a str,
    pub target: PushTarget,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn services_and_apps_keep_their_stored_names() {
        assert_eq!(
            serde_json::to_value([
                PushService::Apns,
                PushService::ApnsSandbox,
                PushService::Fcm
            ])
            .unwrap(),
            serde_json::json!(["apns", "apns-sandbox", "fcm"])
        );
        assert_eq!(
            serde_json::to_value([NativeApp::Store, NativeApp::Debug]).unwrap(),
            serde_json::json!(["store", "debug"])
        );
    }

    #[test]
    fn targets_name_their_kind() {
        let group_id = Uuid::nil();
        let date = NaiveDate::from_ymd_opt(2026, 10, 27).unwrap();

        assert_eq!(
            serde_json::to_value(PushTarget::ScheduleChange { group_id, date }).unwrap(),
            serde_json::json!({ "kind": "scheduleChange", "groupId": group_id, "date": "2026-10-27" })
        );
        assert_eq!(
            serde_json::to_value(PushTarget::Announcement { group_id }).unwrap(),
            serde_json::json!({ "kind": "announcement", "groupId": group_id })
        );
    }
}
