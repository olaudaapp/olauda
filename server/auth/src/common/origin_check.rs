use crate::{error::AppError, state::AppState};
use axum::{
    extract::{Request, State},
    middleware::Next,
    response::Response,
};

/// The login UI is served from this server's own origin, so its requests
/// name it; see [`shared::origin_check`].
pub async fn require_own_origin(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if shared::origin_check::allows(request.method(), request.headers(), &state.config.issuer) {
        Ok(next.run(request).await)
    } else {
        Err(AppError::forbidden("Cross-origin request refused."))
    }
}
