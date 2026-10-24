use super::{dto::*, service::MfaService};
use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthUser, RecentAuth},
    },
    error::AppResult,
    state::AppState,
};
use axum::{Json, extract::State, http::StatusCode};

#[utoipa::path(
    get,
    path = "/mfa/status",
    tag = "internal",
    responses((status = 200, body = MfaStatusDto)),
)]
pub async fn get_mfa_status(
    State(s): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<MfaStatusDto>> {
    Ok(Json(
        MfaService::from_state(&s).get_status(user.user_id).await?,
    ))
}

#[utoipa::path(
    post,
    path = "/mfa/deactivate",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn deactivate(
    State(s): State<AppState>,
    RecentAuth(user): RecentAuth,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    MfaService::from_state(&s)
        .deactivate(user.user_id, user.session_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
