use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(reset_suggestions))
}

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_suggestions))
        .routes(routes!(get_lesson_homework))
        .routes(routes!(answer_homework_question))
        .routes(routes!(get_given_homework))
        .routes(routes!(recap_days))
}
