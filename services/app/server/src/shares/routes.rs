use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// Open to anyone who holds a link.
pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_share))
        .routes(routes!(get_share_link_preview))
        .routes(routes!(report_share).layer(rate_limit::reports()))
}

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_shares))
        .routes(routes!(share_item).layer(rate_limit::content_creation()))
        .routes(routes!(stop_sharing_item))
        .routes(routes!(share_note).layer(rate_limit::content_creation()))
        .routes(routes!(stop_sharing_note))
        .routes(routes!(withdraw_share))
}
