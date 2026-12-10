use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

/// Managed by the API for the superadmins.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_network_blocks, block_network))
        .routes(routes!(unblock_network))
}
