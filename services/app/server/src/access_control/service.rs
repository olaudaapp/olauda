use super::dto::{AccessStatusDto, UpdateAccessControlsDto};
use crate::{
    common::client::ClientInfo,
    error::{AppError, AppResult},
    identity::service_api::AccessControlsDto,
    realtime::event::{Notice, PlatformTopic, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use reqwest::Method;
use serde::Serialize;
use serde_json::json;
use sqlx::PgPool;
use utoipa::ToSchema;
use uuid::Uuid;

/// The switches as stored and as superadmins manage them. Shutdown closes
/// sign-ups without touching `registration_paused`, so ending it restores
/// what sign-ups were set to.
#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccessControls {
    pub registration_paused: bool,
    pub shutdown: bool,
}

impl AccessControls {
    pub const fn registration_open(self) -> bool {
        !self.registration_paused && !self.shutdown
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

pub async fn load(db: &PgPool) -> AppResult<AccessControls> {
    let controls = sqlx::query_as!(
        AccessControls,
        r#"SELECT registration_paused, shutdown FROM access_controls"#
    )
    .fetch_one(db)
    .await?;

    Ok(controls)
}

/// The authorization server mirrors the switches for its auth client. A
/// mirror that fell behind, because it was down while they changed, catches
/// up when the API starts.
pub async fn mirror(state: &AppState) -> AppResult<()> {
    let controls = load(&state.db).await?;
    state
        .auth_server
        .execute(
            Method::PUT,
            "/access-controls",
            None,
            Some(&AccessControlsDto {
                registration_paused: controls.registration_paused,
                shutdown: controls.shutdown,
            }),
        )
        .await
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
            return Err(AppError::bad_request("No switch to change."));
        }

        let mut tx = self.state.db.begin().await?;

        let controls = sqlx::query_as!(
            AccessControls,
            r#"UPDATE access_controls
               SET registration_paused = COALESCE($1, registration_paused),
                   shutdown = COALESCE($2, shutdown)
               RETURNING registration_paused, shutdown"#,
            changes.registration_paused,
            changes.shutdown
        )
        .fetch_one(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::AdminAccessControlsChanged)
            .actor(admin_id)
            .client(client)
            .metadata(json!(changes))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::platform(PlatformTopic::Access)]).await?;

        // Before the commit, so a switch never takes effect here without the
        // auth client knowing.
        self.state
            .auth_server
            .execute(
                Method::PUT,
                "/access-controls",
                None,
                Some(&AccessControlsDto {
                    registration_paused: controls.registration_paused,
                    shutdown: controls.shutdown,
                }),
            )
            .await?;
        tx.commit().await?;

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
        }
    }

    #[test]
    fn registration_is_open_only_without_either_switch() {
        assert!(controls(false, false).registration_open());
        assert!(!controls(true, false).registration_open());
        assert!(!controls(false, true).registration_open());
        assert!(!controls(true, true).registration_open());
    }
}
