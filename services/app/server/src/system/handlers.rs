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
