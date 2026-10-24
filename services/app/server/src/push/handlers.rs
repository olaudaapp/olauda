use super::{
    devices::{self, DeviceRegistration},
    dto::RegisterPushDeviceDto,
};
use crate::{
    common::extractors::AuthUser,
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{Json, extract::State, http::StatusCode};

/// Lets the app on this device receive the account's notifications, or
/// renews its registration, which the app does whenever it starts or comes
/// back. It lasts as long as the session it was made in.
#[utoipa::path(
    put,
    path = "/push/device",
    tag = "push",
    request_body = RegisterPushDeviceDto,
    responses((status = 204), (status = 403)),
)]
pub async fn register_device(
    State(state): State<AppState>,
    user: AuthUser,
    Json(dto): Json<RegisterPushDeviceDto>,
) -> AppResult<StatusCode> {
    // The web app's session belongs to a browser, which receives none.
    if user.web_session.is_some() {
        return Err(AppError::forbidden(
            "Only the native apps receive push notifications.",
        ));
    }

    let device = DeviceRegistration::new(dto, &state.push_secrets)?;
    devices::register(&state.db, user.user_id, user.session_id, device).await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The app on this device receives nothing anymore, as before it signs out.
#[utoipa::path(
    delete,
    path = "/push/device",
    tag = "push",
    responses((status = 204)),
)]
pub async fn unregister_device(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<StatusCode> {
    devices::unregister(&state.db, user.session_id).await?;

    Ok(StatusCode::NO_CONTENT)
}
