use super::{draft::MAX_DRAFT_FILES, handlers::*};
use crate::{assets::file_kind::MAX_UPLOAD_BYTES, common::rate_limit, state::AppState};
use axum::extract::DefaultBodyLimit;
use tower::ServiceBuilder;
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// The file plus room for the multipart framing around it.
const UPLOAD_BODY_LIMIT: usize = MAX_UPLOAD_BYTES + 64 * 1024;
const DRAFT_BODY_LIMIT: usize = MAX_DRAFT_FILES * UPLOAD_BODY_LIMIT;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(
            routes!(upload_group_avatar).layer(
                ServiceBuilder::new()
                    .layer(rate_limit::uploads())
                    .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT)),
            ),
        )
        .routes(
            routes!(upload_user_avatar).layer(
                ServiceBuilder::new()
                    .layer(rate_limit::uploads())
                    .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT)),
            ),
        )
        .routes(routes!(upload_limits))
}

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(
            routes!(upload_attachment).layer(
                ServiceBuilder::new()
                    .layer(rate_limit::uploads())
                    .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT)),
            ),
        )
        .routes(
            routes!(draft_upload).layer(
                ServiceBuilder::new()
                    .layer(rate_limit::uploads())
                    .layer(DefaultBodyLimit::max(DRAFT_BODY_LIMIT)),
            ),
        )
        .routes(
            routes!(replace_group_avatar).layer(
                ServiceBuilder::new()
                    .layer(rate_limit::uploads())
                    .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT)),
            ),
        )
        .routes(routes!(revert_attachment_rotation).layer(rate_limit::uploads()))
}
