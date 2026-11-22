use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

pub fn router() -> OpenApiRouter<AppState> {
    // Every sign-in passes both once; the burst covers a class signing in at
    // the start of a lesson behind one address.
    let sign_in = OpenApiRouter::new()
        .routes(routes!(login))
        .routes(routes!(callback))
        .layer(rate_limit::per_client(60, Duration::from_millis(500)));

    OpenApiRouter::new()
        .merge(sign_in)
        .routes(routes!(refresh).layer(rate_limit::per_visit()))
        .routes(routes!(logout))
        .routes(routes!(get_me))
}
