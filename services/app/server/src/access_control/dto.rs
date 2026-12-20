use crate::common::{app_version::AppVersion, patch};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// What the sign-in and sign-up pages need to know before anyone signs in.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccessStatusDto {
    pub registration_open: bool,
    pub shutdown: bool,
}

/// The access controls as superadmins manage them.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminAccessControlsDto {
    pub registration_paused: bool,
    pub shutdown: bool,
    /// The oldest iOS app version served; `null` serves every version.
    #[schema(value_type = Option<String>, example = "2026.1201.0")]
    pub min_ios_version: Option<AppVersion>,
    /// The oldest Android app version served; `null` serves every version.
    #[schema(value_type = Option<String>, example = "2026.1201.0")]
    pub min_android_version: Option<AppVersion>,
    /// The newest app version this API was built with: no minimum can be
    /// newer.
    #[schema(value_type = Option<String>, example = "2026.1219.1")]
    pub newest_app_version: Option<AppVersion>,
}

/// Each setting is changed only when sent, so two admins changing different
/// ones at once never undo each other. Serialized as is for the audit log.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateAccessControlsDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub registration_paused: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shutdown: Option<bool>,
    /// `YYYY.MMDD.N`; `null` serves every iOS version again.
    #[serde(
        default,
        deserialize_with = "patch::nullable",
        skip_serializing_if = "Option::is_none"
    )]
    #[schema(value_type = Option<String>, example = "2026.1201.0")]
    pub min_ios_version: Option<Option<AppVersion>>,
    /// `YYYY.MMDD.N`; `null` serves every Android version again.
    #[serde(
        default,
        deserialize_with = "patch::nullable",
        skip_serializing_if = "Option::is_none"
    )]
    #[schema(value_type = Option<String>, example = "2026.1201.0")]
    pub min_android_version: Option<Option<AppVersion>>,
}

impl UpdateAccessControlsDto {
    pub const fn is_empty(&self) -> bool {
        self.registration_paused.is_none()
            && self.shutdown.is_none()
            && self.min_ios_version.is_none()
            && self.min_android_version.is_none()
    }

    /// Whether a switch the authorization server mirrors is among the changes.
    pub const fn changes_switches(&self) -> bool {
        self.registration_paused.is_some() || self.shutdown.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn parse(body: serde_json::Value) -> UpdateAccessControlsDto {
        serde_json::from_value(body).unwrap()
    }

    #[test]
    fn only_sent_switches_are_changed_and_logged() {
        let changes = parse(json!({ "shutdown": true }));
        assert_eq!(changes.registration_paused, None);
        assert_eq!(json!(changes), json!({ "shutdown": true }));
    }

    #[test]
    fn a_body_without_switches_is_empty() {
        assert!(parse(json!({})).is_empty());
        assert!(!parse(json!({ "registrationPaused": false })).is_empty());
    }

    #[test]
    fn a_minimum_can_be_left_alone_set_or_cleared() {
        let left = parse(json!({ "shutdown": false }));
        assert_eq!(left.min_ios_version, None);
        assert!(!left.is_empty());

        let set = parse(json!({ "minIosVersion": "2026.1201.0" }));
        assert_eq!(
            set.min_ios_version,
            Some(Some("2026.1201.0".parse().unwrap()))
        );
        assert!(!set.is_empty());
        assert!(!set.changes_switches());

        let cleared = parse(json!({ "minAndroidVersion": null }));
        assert_eq!(cleared.min_android_version, Some(None));
        assert_eq!(json!(cleared), json!({ "minAndroidVersion": null }));
    }

    #[test]
    fn a_minimum_that_is_no_version_is_rejected() {
        let body = json!({ "minIosVersion": "2026.12" });
        assert!(serde_json::from_value::<UpdateAccessControlsDto>(body).is_err());
    }

    #[test]
    fn unknown_switches_are_rejected() {
        let body = json!({ "lockdown": true });
        assert!(serde_json::from_value::<UpdateAccessControlsDto>(body).is_err());
    }
}
