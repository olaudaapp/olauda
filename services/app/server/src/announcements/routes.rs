use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_announcements))
        .routes(routes!(mark_announcements_read))
        .routes(routes!(create_announcement).layer(rate_limit::content_creation()))
        .routes(routes!(suggest_announcement).layer(rate_limit::content_creation()))
        .routes(routes!(delete_announcement))
}
