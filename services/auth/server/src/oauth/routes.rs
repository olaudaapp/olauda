use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Signing in and up with Google and Apple at the auth client.
pub fn auth_client_router() -> OpenApiRouter<AppState> {
    // A sign-in takes two requests (start and callback) per person.
    OpenApiRouter::new()
        .routes(routes!(initiate_google_oauth))
        .routes(routes!(handle_google_callback))
        .routes(routes!(initiate_apple_oauth))
        .routes(routes!(sign_up_with_provider))
        .layer(rate_limit::per_client(60, Duration::from_millis(500)))
}

/// Apple's answer, which it posts from its own origin, and the callback it
/// leads to.
pub fn apple_callback_router() -> OpenApiRouter<AppState> {
    // An answer takes two requests: the post and the callback.
    OpenApiRouter::new()
        .routes(routes!(receive_apple_answer, handle_apple_callback))
        .layer(rate_limit::per_client(60, Duration::from_millis(500)))
}

/// Unlinking Google and Apple in the app's settings; linking them is an
/// account action.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(unlink_google_account))
        .routes(routes!(unlink_apple_account))
        .routes(routes!(get_linked_providers))
}
