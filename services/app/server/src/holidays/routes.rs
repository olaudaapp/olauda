use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_countries))
        .routes(routes!(get_areas))
        .routes(routes!(detect_region))
        .routes(routes!(get_school_rules))
}

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_group_holidays))
        .routes(routes!(get_days_off))
        .routes(routes!(add_day_off).layer(rate_limit::content_creation()))
        .routes(routes!(update_day_off, delete_day_off))
        .routes(routes!(set_holiday))
}
