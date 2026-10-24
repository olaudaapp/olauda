use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Signing in and up with Google at the auth client.
pub fn auth_client_router() -> OpenApiRouter<AppState> {
    // A Google sign-in takes two requests (start and callback) per person.
    OpenApiRouter::new()
        .routes(routes!(initiate_google_oauth))
        .routes(routes!(sign_up_with_google))
        .routes(routes!(handle_google_callback))
        .layer(rate_limit::per_client(60, Duration::from_millis(500)))
}

/// Unlinking Google in the app's settings; linking it is an account action.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(unlink_google_account))
        .routes(routes!(get_linked_providers))
}
