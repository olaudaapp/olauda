use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

pub fn router() -> OpenApiRouter<AppState> {
    // Every sign-in passes /authorize twice and /token once; the native apps
    // refresh every few minutes. The burst covers a class starting together.
    let protocol = OpenApiRouter::new()
        .routes(routes!(authorize))
        .routes(routes!(resume_authorization))
        .routes(routes!(token))
        .routes(routes!(revoke))
        .routes(routes!(userinfo))
        .routes(routes!(logout))
        .layer(rate_limit::per_client(120, Duration::from_millis(250)));

    OpenApiRouter::new()
        .routes(routes!(discovery))
        .routes(routes!(authorization_server_metadata))
        .routes(routes!(jwks))
        .merge(protocol)
}
