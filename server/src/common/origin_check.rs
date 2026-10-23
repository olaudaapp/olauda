use crate::{error::AppError, state::AppState};
use axum::{
    extract::{Request, State},
    middleware::Next,
    response::Response,
};

/// The session cookie belongs to the web app, so a changing request that
/// carries it has to come from the web app's exact origin; see
/// [`shared::origin_check`]. Native apps authenticate with a bearer token and
/// send no cookies.
pub async fn require_app_origin(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if shared::origin_check::allows(
        request.method(),
        request.headers(),
        &state.config.app_origin,
    ) {
        Ok(next.run(request).await)
    } else {
        Err(AppError::forbidden("Cross-origin request refused."))
    }
}
