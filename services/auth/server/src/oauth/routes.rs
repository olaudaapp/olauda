use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// A sign-in with Google or Apple takes two requests (start and callback)
/// per person; Apple's callback takes a third.
fn per_client_pace() -> rate_limit::ClientRateLimit {
    rate_limit::per_client(60, Duration::from_millis(500))
}

/// Signing in and up with Google and Apple at the auth client.
pub fn auth_client_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_pending_sign_up))
        .routes(routes!(initiate_google_oauth))
        .routes(routes!(sign_up_with_google))
        .routes(routes!(handle_google_callback))
        .routes(routes!(initiate_apple_oauth))
        .routes(routes!(sign_up_with_apple))
        .routes(routes!(handle_apple_callback))
        .layer(per_client_pace())
}

/// Apple posts its answer from its own site. The post carries none of this
/// origin's cookies and changes nothing, so it stays outside the auth
/// client's checks of origin and network; the callback it leads to applies
/// them.
pub fn provider_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(receive_apple_answer))
        .layer(per_client_pace())
}

/// Unlinking Google or Apple in the app's settings; linking them is an
/// account action.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(unlink_google_account))
        .routes(routes!(unlink_apple_account))
        .routes(routes!(get_linked_providers))
}
