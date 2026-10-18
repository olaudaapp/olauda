use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_todos))
        .routes(routes!(create_todo).layer(rate_limit::content_creation()))
        .routes(routes!(update_todo, delete_todo))
        .routes(routes!(set_todo_completed))
        .routes(routes!(move_todo))
}
