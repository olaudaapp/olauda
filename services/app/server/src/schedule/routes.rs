use super::handlers::*;
use crate::{assets::file_kind::MAX_UPLOAD_BYTES, common::rate_limit, state::AppState};
use axum::extract::DefaultBodyLimit;
use tower::ServiceBuilder;
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

const UPLOAD_BODY_LIMIT: usize = MAX_UPLOAD_BYTES + 64 * 1024;

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_schedule))
        .routes(routes!(get_subs))
        .routes(routes!(get_subjects))
}

/// Mounted under `/groups/{group_id}` with the upload timeout and body limit.
pub fn upload_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(
        routes!(import_schedule_image).layer(
            ServiceBuilder::new()
                .layer(rate_limit::uploads())
                .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT)),
        ),
    )
}
