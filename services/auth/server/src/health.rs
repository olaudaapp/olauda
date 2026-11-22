//! The deployment's liveness check. Caddy routes only the protocol and the
//! auth client's paths to this server, so it is reachable on the services
//! network alone.

use crate::state::AppState;
use axum::Json;
use serde::Serialize;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthDto {
    pub status: &'static str,
}

/// Answers as soon as the server takes requests.
#[utoipa::path(
    get,
    path = "/health",
    tag = "system",
    responses((status = 200, body = HealthDto)),
)]
pub async fn health() -> Json<HealthDto> {
    Json(HealthDto { status: "ok" })
}

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(health))
}
