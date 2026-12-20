use super::dto::{AccessStatusDto, AdminAccessControlsDto, UpdateAccessControlsDto};
use crate::{
    common::{
        app_version::{self, AppVersion, MinimumAppVersions},
        client::ClientInfo,
    },
    error::{AppError, AppResult},
    identity::service_api::AccessControlsDto,
    realtime::event::{Notice, PlatformTopic, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use reqwest::Method;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

/// The access controls as stored. Shutdown closes sign-ups without touching
/// `registration_paused`, so ending it restores what sign-ups were set to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AccessControls {
    pub registration_paused: bool,
    pub shutdown: bool,
    pub min_ios_version: Option<AppVersion>,
    pub min_android_version: Option<AppVersion>,
}

impl AccessControls {
    pub const fn registration_open(self) -> bool {
        !self.registration_paused && !self.shutdown
    }

    pub const fn minimum_app_versions(self) -> MinimumAppVersions {
        MinimumAppVersions {
            ios: self.min_ios_version,
            android: self.min_android_version,
        }
    }
}

impl From<AccessControls> for AccessStatusDto {
    fn from(controls: AccessControls) -> Self {
        Self {
            registration_open: controls.registration_open(),
            shutdown: controls.shutdown,
        }
    }
}

impl From<AccessControls> for AdminAccessControlsDto {
    fn from(controls: AccessControls) -> Self {
        Self {
            registration_paused: controls.registration_paused,
            shutdown: controls.shutdown,
            min_ios_version: controls.min_ios_version,
            min_android_version: controls.min_android_version,
            newest_app_version: app_version::newest(),
        }
    }
}

impl From<AccessControls> for AccessControlsDto {
    fn from(controls: AccessControls) -> Self {
        Self {
            registration_paused: controls.registration_paused,
            shutdown: controls.shutdown,
        }
    }
}

/// A row of `access_controls`; its versions are text the table checks for
/// three numbers.
struct AccessControlsRow {
    registration_paused: bool,
    shutdown: bool,
    min_ios_version: Option<String>,
    min_android_version: Option<String>,
}

impl TryFrom<AccessControlsRow> for AccessControls {
    type Error = AppError;

    fn try_from(row: AccessControlsRow) -> AppResult<Self> {
        let version = |raw: Option<String>| {
            raw.map(|raw| {
                raw.parse::<AppVersion>().map_err(|()| {
                    AppError::internal(format!("Stored app version {raw:?} is no version"))
                })
            })
            .transpose()
        };
        Ok(Self {
            registration_paused: row.registration_paused,
            shutdown: row.shutdown,
            min_ios_version: version(row.min_ios_version)?,
            min_android_version: version(row.min_android_version)?,
        })
    }
}

pub async fn load(db: &PgPool) -> AppResult<AccessControls> {
    sqlx::query_as!(
        AccessControlsRow,
        r#"SELECT registration_paused, shutdown, min_ios_version, min_android_version
           FROM access_controls"#
    )
    .fetch_one(db)
    .await?
    .try_into()
}

/// The authorization server mirrors the switches for its auth client. A
/// mirror that fell behind, because it was down while they changed, catches
/// up when the API starts.
pub async fn mirror(state: &AppState) -> AppResult<()> {
    let controls = load(&state.db).await?;
    send_to_auth_server(state, controls).await
}

async fn send_to_auth_server(state: &AppState, controls: AccessControls) -> AppResult<()> {
    state
        .auth_server
        .execute(
            Method::PUT,
            "/access-controls",
            None,
            Some(&AccessControlsDto::from(controls)),
        )
        .await
}

/// The fields of `changes` holding a minimum that cannot be one.
fn invalid_minimums(changes: &UpdateAccessControlsDto, newest: Option<AppVersion>) -> Vec<String> {
    [
        ("minIosVersion", changes.min_ios_version),
        ("minAndroidVersion", changes.min_android_version),
    ]
    .into_iter()
    .filter(|(_, minimum)| {
        minimum
            .flatten()
            .is_some_and(|minimum| minimum.check_as_minimum(newest).is_err())
    })
    .map(|(field, _)| field.to_owned())
    .collect()
}

pub struct AccessControlService {
    state: AppState,
}

impl AccessControlService {
    pub fn from_state(s: &AppState) -> Self {
        Self { state: s.clone() }
    }

    pub async fn update(
        &self,
        changes: &UpdateAccessControlsDto,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<AccessControls> {
        if changes.is_empty() {
            return Err(AppError::bad_request("Nothing to change."));
        }
        let invalid = invalid_minimums(changes, app_version::newest());
        if !invalid.is_empty() {
            return Err(AppError::Validation(invalid));
        }

        let mut tx = self.state.db.begin().await?;

        // A minimum can be cleared, so whether it changed travels apart from
        // its value. Versions are stored in their canonical form.
        let ios = changes.min_ios_version.map(|v| v.map(|v| v.to_string()));
        let android = changes
            .min_android_version
            .map(|v| v.map(|v| v.to_string()));
        let controls: AccessControls = sqlx::query_as!(
            AccessControlsRow,
            r#"UPDATE access_controls
               SET registration_paused = COALESCE($1, registration_paused),
                   shutdown = COALESCE($2, shutdown),
                   min_ios_version = CASE WHEN $3 THEN $4 ELSE min_ios_version END,
                   min_android_version = CASE WHEN $5 THEN $6 ELSE min_android_version END
               RETURNING registration_paused, shutdown, min_ios_version, min_android_version"#,
            changes.registration_paused,
            changes.shutdown,
            ios.is_some(),
            ios.flatten(),
            android.is_some(),
            android.flatten(),
        )
        .fetch_one(&mut *tx)
        .await?
        .try_into()?;

        SecurityEvent::new(SecurityEventKind::AdminAccessControlsChanged)
            .actor(admin_id)
            .client(client)
            .metadata(json!(changes))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::platform(PlatformTopic::Access)]).await?;

        // Before the commit, so a switch never takes effect here without the
        // auth client knowing. The minimums are the API's alone.
        if changes.changes_switches() {
            send_to_auth_server(&self.state, controls).await?;
        }
        tx.commit().await?;

        self.state.app_versions.set(controls.minimum_app_versions());

        Ok(controls)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn controls(registration_paused: bool, shutdown: bool) -> AccessControls {
        AccessControls {
            registration_paused,
            shutdown,
            min_ios_version: None,
            min_android_version: None,
        }
    }

    fn row(ios: Option<&str>) -> AccessControlsRow {
        AccessControlsRow {
            registration_paused: false,
            shutdown: false,
            min_ios_version: ios.map(str::to_owned),
            min_android_version: None,
        }
    }

    fn update(body: serde_json::Value) -> UpdateAccessControlsDto {
        serde_json::from_value(body).unwrap()
    }

    #[test]
    fn registration_is_open_only_without_either_switch() {
        assert!(controls(false, false).registration_open());
        assert!(!controls(true, false).registration_open());
        assert!(!controls(false, true).registration_open());
        assert!(!controls(true, true).registration_open());
    }

    #[test]
    fn stored_minimums_are_read_as_versions() {
        let controls = AccessControls::try_from(row(Some("2026.1201.0"))).unwrap();
        assert_eq!(
            controls.minimum_app_versions().ios,
            Some("2026.1201.0".parse().unwrap())
        );
        assert!(AccessControls::try_from(row(Some("next"))).is_err());
    }

    #[test]
    fn a_minimum_must_name_a_day_and_an_app_already_built() {
        let newest = Some("2026.1219.1".parse().unwrap());
        let valid = update(json!({ "minIosVersion": "2026.1201.0", "minAndroidVersion": null }));
        assert!(invalid_minimums(&valid, newest).is_empty());

        let invalid =
            update(json!({ "minIosVersion": "2026.1301.0", "minAndroidVersion": "2027.101.0" }));
        assert_eq!(
            invalid_minimums(&invalid, newest),
            ["minIosVersion", "minAndroidVersion"]
        );
    }
}
