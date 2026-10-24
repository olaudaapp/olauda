use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Two-factor authentication in the app's settings, passed on by the API.
/// Turning it on and new recovery codes are account actions.
pub fn internal_router() -> OpenApiRouter<AppState> {
    let sensitive = OpenApiRouter::new()
        .routes(routes!(deactivate))
        .layer(rate_limit::per_client(10, Duration::from_secs(2)));

    OpenApiRouter::new()
        .merge(sensitive)
        .routes(routes!(get_mfa_status))
}
