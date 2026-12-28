use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Kept apart from the request timeout, which would cut every stream off.
pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(events))
        .routes(routes!(public_events))
        .routes(routes!(invite_events))
        .routes(routes!(share_events))
        .routes(routes!(join_request_events))
}
