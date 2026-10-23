use super::{
    dto::{PasskeyReauthDto, PasswordReauthDto, ReauthStatus},
    service::ReauthService,
};
use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthUser, ValidatedJson},
    },
    error::AppResult,
    state::AppState,
};
use axum::{Json, extract::State, http::StatusCode};
use shared::account::{GoogleAuthUrlDto, PasskeyChallengeDto, SecondFactorProof};

/// How the user can confirm who they are, and until when a confirmation
/// still counts.
#[utoipa::path(
    get,
    path = "/auth/reauth",
    tag = "internal",
    responses((status = 200, body = ReauthStatus)),
)]
pub async fn get_reauth_status(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<ReauthStatus>> {
    Ok(Json(ReauthService::from_state(&state).status(&user).await?))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/password",
    tag = "internal",
    request_body = PasswordReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<PasswordReauthDto>,
) -> AppResult<StatusCode> {
    ReauthService::from_state(&state)
        .with_password(&user, dto.password, dto.second_factor.as_ref(), &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/reauth/passkey/start",
    tag = "internal",
    responses((status = 200, body = PasskeyChallengeDto)),
)]
pub async fn start_passkey(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<PasskeyChallengeDto>> {
    let (challenge_id, options) = ReauthService::from_state(&state)
        .start_passkey(&user)
        .await?;

    Ok(Json(PasskeyChallengeDto {
        challenge_id,
        options,
    }))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/passkey/finish",
    tag = "internal",
    request_body = PasskeyReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_passkey(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Json(dto): Json<PasskeyReauthDto>,
) -> AppResult<StatusCode> {
    ReauthService::from_state(&state)
        .finish_passkey(&user, dto.challenge_id, &dto.credential, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The link the browser follows to confirm with Google.
#[utoipa::path(
    post,
    path = "/auth/reauth/google/start",
    tag = "internal",
    responses((status = 200, body = GoogleAuthUrlDto)),
)]
pub async fn start_google(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<GoogleAuthUrlDto>> {
    let url = ReauthService::from_state(&state)
        .start_google(&user)
        .await?;

    Ok(Json(GoogleAuthUrlDto { url }))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/google/second-factor",
    tag = "internal",
    request_body = SecondFactorProof,
    responses((status = 204)),
)]
pub async fn confirm_google_second_factor(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(proof): ValidatedJson<SecondFactorProof>,
) -> AppResult<StatusCode> {
    ReauthService::from_state(&state)
        .finish_google(&user, &proof, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
