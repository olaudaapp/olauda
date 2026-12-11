use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Registration is open to anyone, called from the assistants' servers. Many
/// users connect through the same few of them, so the burst is generous; an
/// abandoned registration is removed after a day. Counted per subscriber, as
/// each registration is stored before anyone signed in.
pub fn protocol_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(register_client))
        .layer(rate_limit::per_site(60, Duration::from_secs(1)))
}

/// The consent page at the auth client.
pub fn auth_client_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(get_consent_request, decide_consent))
}

/// The connected assistants, listed and disconnected by the API on the
/// user's behalf.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_connected_agents))
        .routes(routes!(disconnect_agent))
}
