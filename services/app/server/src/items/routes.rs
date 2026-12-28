use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_items))
        .routes(routes!(get_item_completions))
        .routes(routes!(create_item).layer(rate_limit::content_creation()))
        .routes(routes!(report_item).layer(rate_limit::reports()))
        .routes(routes!(get_item_by_id, update_item, delete_item))
        .routes(routes!(update_item_note))
        .routes(routes!(add_attachment))
        .routes(routes!(remove_attachment))
}

/// Longer-timeout item routes mounted under `/groups/{group_id}` alongside
/// uploads so solution generation has room for multimodal model inference.
pub fn upload_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(generate_item_solution).layer(rate_limit::content_creation()))
}
