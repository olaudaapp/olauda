use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

/// The MCP endpoint and where assistants learn how to reach it. Its pace is
/// set per user and assistant by the endpoint itself (`super::limits`).
pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(handle_mcp, refuse_mcp_stream))
        .routes(routes!(get_protected_resource))
        .routes(routes!(get_protected_resource_root))
}
