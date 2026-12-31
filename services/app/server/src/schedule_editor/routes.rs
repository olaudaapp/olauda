use super::handlers::*;
use crate::{assets::file_kind::MAX_UPLOAD_BYTES, common::rate_limit, state::AppState};
use axum::extract::DefaultBodyLimit;
use tower::ServiceBuilder;
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// A whole timetable is replaced at once. Its 250 lessons at most, each with
/// three ids and a room name of up to 100 characters, stay well below this.
const SCHEDULE_BODY_LIMIT_BYTES: usize = 256 * 1024;
const UPLOAD_BODY_LIMIT: usize = MAX_UPLOAD_BYTES + 64 * 1024;

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_subjects_admin))
        .routes(routes!(create_subject).layer(rate_limit::content_creation()))
        .routes(routes!(update_subject, delete_subject))
        .routes(routes!(create_course).layer(rate_limit::content_creation()))
        .routes(routes!(update_course, delete_course))
        .routes(routes!(get_timetables_admin))
        .routes(routes!(move_timetable, delete_timetable))
        .routes(routes!(get_schedule_admin))
        .routes(
            routes!(replace_schedule_admin).layer(DefaultBodyLimit::max(SCHEDULE_BODY_LIMIT_BYTES)),
        )
        .routes(routes!(save_schedule_times))
        .routes(routes!(save_ab_weeks))
        .routes(routes!(get_schedule_subs_admin))
        .routes(routes!(save_schedule_sub).layer(rate_limit::content_creation()))
        .routes(routes!(delete_schedule_sub))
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
