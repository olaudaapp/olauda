use crate::{
    common::app_version::{AppVersion, NativePlatform},
    state::AppState,
};
use axum::{extract::State, http::HeaderMap};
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

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AppConfigDto {
    /// The oldest version of the asking platform's app (`X-Client-Platform`)
    /// the API serves; `null` while every version is served, and always for
    /// the web app.
    #[schema(value_type = Option<String>, example = "2026.1201.0")]
    pub min_version: Option<AppVersion>,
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
pub async fn app_config(State(s): State<AppState>, headers: HeaderMap) -> axum::Json<AppConfigDto> {
    axum::Json(AppConfigDto {
        min_version: NativePlatform::of(&headers)
            .and_then(|platform| s.app_versions.minimum_for(platform)),
    })
}
