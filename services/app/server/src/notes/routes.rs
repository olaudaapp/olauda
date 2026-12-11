use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_notes))
        .routes(routes!(create_note).layer(rate_limit::content_creation()))
        .routes(routes!(report_note).layer(rate_limit::reports()))
        .routes(routes!(get_note, update_note, delete_note))
        .routes(routes!(add_note_attachment))
        .routes(routes!(remove_note_attachment))
}

/// Mounted under `/groups/{group_id}` alongside uploads, whose longer timeout
/// leaves the model room to read the files.
pub fn upload_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(draft_note))
}
