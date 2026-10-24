use crate::common::app_version::{self, AppVersion};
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
    /// The oldest version of the iOS and Android apps the API serves today;
    /// a version stays served for 30 days after it was built.
    #[schema(value_type = String, example = "2026.924.0")]
    pub min_version: AppVersion,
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
pub async fn app_config() -> axum::Json<AppConfigDto> {
    axum::Json(AppConfigDto {
        min_version: app_version::minimum_supported(),
    })
}
