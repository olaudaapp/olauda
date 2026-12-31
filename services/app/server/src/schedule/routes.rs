use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_timetables))
        .routes(routes!(get_schedule))
        .routes(routes!(get_subs))
        .routes(routes!(get_subjects))
        .routes(routes!(add_short_days).layer(rate_limit::content_creation()))
        .routes(routes!(update_short_days, delete_short_days))
        .routes(routes!(
            get_calendar_feed,
            renew_calendar_feed,
            remove_calendar_feed
        ))
}

/// The calendar feeds calendar apps fetch, which carry their own credential.
pub fn calendar_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(get_calendar_file))
}
