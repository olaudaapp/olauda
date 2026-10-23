use crate::{common::app_version::AppVersion, state::AppState};
use axum::extract::State;
use chrono::{DateTime, Utc};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthDto {
    pub status: &'static str,
    pub timestamp: DateTime<Utc>,
}

/// Liveness check for the deployment.
#[utoipa::path(
    get,
    path = "/system/status",
    tag = "system",
    responses((status = 200, body = HealthDto)),
)]
pub async fn health() -> axum::Json<HealthDto> {
    axum::Json(HealthDto {
        status: "ok",
        timestamp: Utc::now(),
    })
}

/// The oldest app version the API serves, per platform; `null` where every
/// version is served.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MinAppVersionsDto {
    #[schema(value_type = Option<String>, example = "1.4.0")]
    pub ios: Option<AppVersion>,
    #[schema(value_type = Option<String>, example = "1.4.0")]
    pub android: Option<AppVersion>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AppConfigDto {
    pub min_versions: MinAppVersionsDto,
}

/// What a native app checks at start, before anything else: whether it is
/// still recent enough. Open to every version, so an outdated app can tell
/// its user to update.
#[utoipa::path(
    get,
    path = "/app-config",
    tag = "system",
    responses((status = 200, body = AppConfigDto)),
)]
pub async fn app_config(State(state): State<AppState>) -> axum::Json<AppConfigDto> {
    let minimums = state.config.min_app_versions;

    axum::Json(AppConfigDto {
        min_versions: MinAppVersionsDto {
            ios: minimums.ios,
            android: minimums.android,
        },
    })
}
