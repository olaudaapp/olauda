use super::{access, access::AccessStatusDto};
use crate::{
    auth::{
        dto::*,
        service::{AuthService, clear_mfa_pending_cookie},
        sign_in_methods::{self, SignInMethods},
        token::TokenService,
    },
    common::{
        account::{
            ChangePasswordDto, PasskeyChallengeDto, SecondFactorProof, SessionListDto,
            SetPasswordDto,
        },
        client::ClientInfo,
        extractors::{AuthUser, MfaPending, RecentAuth, ValidatedJson},
    },
    error::{AppError, AppResult},
    passkeys::service::PasskeyService,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use axum_extra::extract::CookieJar;
use chrono::Utc;
use uuid::Uuid;

/// Whether sign-ups are open and whether the platform is shut down.
#[utoipa::path(
    get,
    path = "/auth/access",
    tag = "auth",
    responses((status = 200, body = AccessStatusDto)),
)]
pub async fn get_access_status(State(state): State<AppState>) -> AppResult<Json<AccessStatusDto>> {
    Ok(Json(access::status(&state.db).await?))
}

/// Signs in with email and password. An account with two-factor
/// authentication gets a pending sign-in instead of a session.
#[utoipa::path(
    post,
    path = "/auth/login",
    tag = "auth",
    request_body = LoginDto,
    responses((status = 200, body = SignInResultDto)),
)]
pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<LoginDto>,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    let (jar, result) = AuthService::from_state(&state)
        .login(jar, dto, &client)
        .await?
        .into_parts();

    Ok((jar, Json(result)))
}

/// Tells the sign-in page whether to offer a passkey besides the code. Only
/// whoever already passed the first factor can ask.
#[utoipa::path(
    get,
    path = "/auth/mfa/challenge",
    tag = "auth",
    responses((status = 200, body = MfaChallengeDto)),
)]
pub async fn get_mfa_challenge(
    State(state): State<AppState>,
    pending: MfaPending,
) -> AppResult<Json<MfaChallengeDto>> {
    let methods = sign_in_methods::load(&state.db, pending.user_id).await?;

    Ok(Json(MfaChallengeDto {
        expires_in: (pending.expires_at - Utc::now()).num_seconds().max(0),
        passkey_available: methods.passkeys > 0,
    }))
}

#[utoipa::path(
    post,
    path = "/auth/mfa/verify",
    tag = "auth",
    request_body = SecondFactorProof,
    responses((status = 200, body = MfaSignInDto)),
)]
pub async fn verify_mfa(
    State(state): State<AppState>,
    jar: CookieJar,
    pending: MfaPending,
    client: ClientInfo,
    ValidatedJson(proof): ValidatedJson<SecondFactorProof>,
) -> AppResult<(CookieJar, Json<MfaSignInDto>)> {
    let (jar, recovery_codes_left) = AuthService::from_state(&state)
        .verify_mfa(jar, &proof, pending.user_id, &client)
        .await?;

    Ok((
        jar,
        Json(MfaSignInDto {
            recovery_codes_left,
        }),
    ))
}

#[utoipa::path(
    post,
    path = "/auth/mfa/passkey/challenge",
    tag = "auth",
    responses((status = 200, body = PasskeyChallengeDto)),
)]
pub async fn start_mfa_passkey(
    State(state): State<AppState>,
    pending: MfaPending,
) -> AppResult<Json<PasskeyChallengeDto>> {
    let (challenge_id, options) = PasskeyService::from_state(&state)
        .start_bound_authentication(pending.user_id)
        .await?;

    Ok(Json(PasskeyChallengeDto {
        challenge_id,
        options,
    }))
}

#[utoipa::path(
    post,
    path = "/auth/mfa/passkey/verify",
    tag = "auth",
    request_body = crate::passkeys::dto::SignInDto,
    responses((status = 204)),
)]
pub async fn verify_mfa_passkey(
    State(state): State<AppState>,
    jar: CookieJar,
    pending: MfaPending,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<crate::passkeys::dto::SignInDto>,
) -> AppResult<(CookieJar, StatusCode)> {
    let jar = PasskeyService::from_state(&state)
        .finish_second_factor(
            jar,
            pending.user_id,
            dto.challenge_id,
            &dto.credential,
            &client,
        )
        .await?;

    Ok((jar, StatusCode::NO_CONTENT))
}

#[utoipa::path(
    post,
    path = "/auth/mfa/cancel",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn cancel_mfa(jar: CookieJar) -> (CookieJar, StatusCode) {
    (jar.add(clear_mfa_pending_cookie()), StatusCode::NO_CONTENT)
}

/// Stores the sign-up and mails its confirmation code.
#[utoipa::path(
    post,
    path = "/auth/register",
    tag = "auth",
    request_body = RegisterDto,
    responses((status = 204)),
)]
pub async fn register(
    State(state): State<AppState>,
    ValidatedJson(dto): ValidatedJson<RegisterDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state).register(dto).await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Entering the emailed code with the password chosen at sign-up creates the
/// account and signs it in.
#[utoipa::path(
    post,
    path = "/auth/verify",
    tag = "auth",
    request_body = ConfirmSignUpDto,
    responses((status = 204)),
)]
pub async fn confirm_sign_up(
    State(state): State<AppState>,
    jar: CookieJar,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ConfirmSignUpDto>,
) -> AppResult<(CookieJar, StatusCode)> {
    let jar = AuthService::from_state(&state)
        .confirm_sign_up(jar, &dto.email, &dto.code, dto.password, &client)
        .await?;

    Ok((jar, StatusCode::NO_CONTENT))
}

/// Answers the same whether or not a code was sent, so it reveals nothing
/// about the address.
#[utoipa::path(
    post,
    path = "/auth/verify/resend",
    tag = "auth",
    request_body = ResendVerificationDto,
    responses((status = 204)),
)]
pub async fn resend_verification(
    State(state): State<AppState>,
    ValidatedJson(dto): ValidatedJson<ResendVerificationDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .resend_verification(&dto.email)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Answers the same whether or not the address has an account.
#[utoipa::path(
    post,
    path = "/auth/forgot",
    tag = "auth",
    request_body = ForgotPasswordDto,
    responses((status = 204)),
)]
pub async fn forgot_password(
    State(state): State<AppState>,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ForgotPasswordDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .forgot_password(&dto.email, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Trades the emailed code for the token that sets the new password.
#[utoipa::path(
    post,
    path = "/auth/reset/verify",
    tag = "auth",
    request_body = ResetPasswordVerifyDto,
    responses((status = 200, body = ResetTokenDto)),
)]
pub async fn verify_reset_token(
    State(state): State<AppState>,
    ValidatedJson(dto): ValidatedJson<ResetPasswordVerifyDto>,
) -> AppResult<Json<ResetTokenDto>> {
    let reset_token = AuthService::from_state(&state)
        .verify_reset_token(&dto.email, &dto.code)
        .await?;

    Ok(Json(ResetTokenDto { reset_token }))
}

#[utoipa::path(
    post,
    path = "/auth/reset",
    tag = "auth",
    request_body = ResetPasswordDto,
    responses((status = 204)),
)]
pub async fn reset_password(
    State(state): State<AppState>,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ResetPasswordDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .reset_password(&dto.reset_token, &dto.password, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Deletes the account. The API calls this once it has checked that the
/// account may go, and deletes the user's data after it.
#[utoipa::path(
    delete,
    path = "/auth/me",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn delete_account(
    State(state): State<AppState>,
    RecentAuth(user): RecentAuth,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .delete_account(user.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Every other session ends; this one continues.
#[utoipa::path(
    post,
    path = "/auth/change-password",
    tag = "internal",
    request_body = ChangePasswordDto,
    responses((status = 204)),
)]
pub async fn change_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ChangePasswordDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .change_password(
            user.user_id,
            user.session_id,
            dto.current_password,
            dto.new_password,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Mails the code that lets a passwordless account set its first password.
#[utoipa::path(
    post,
    path = "/auth/set-password/code",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn request_password_setup_code(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .request_password_setup_code(user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/set-password",
    tag = "internal",
    request_body = SetPasswordDto,
    responses((status = 204)),
)]
pub async fn set_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<SetPasswordDto>,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .set_initial_password(
            user.user_id,
            user.session_id,
            &dto.code,
            dto.new_password,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/auth/sign-in-methods",
    tag = "internal",
    responses((status = 200, body = SignInMethods)),
)]
pub async fn get_sign_in_methods(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<SignInMethods>> {
    Ok(Json(sign_in_methods::load(&state.db, user.user_id).await?))
}

#[utoipa::path(
    delete,
    path = "/auth/password",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn remove_password(
    State(state): State<AppState>,
    RecentAuth(user): RecentAuth,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .remove_password(user.user_id, user.session_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/logout-all",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn logout_all(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .sign_out_everywhere(user.user_id, None, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/logout-others",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn logout_all_others(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    AuthService::from_state(&state)
        .sign_out_everywhere(user.user_id, Some(user.session_id), &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/auth/sessions",
    tag = "internal",
    responses((status = 200, body = SessionListDto)),
)]
pub async fn list_sessions(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<SessionListDto>> {
    let sessions = TokenService::from_state(&state)
        .list_active_sessions(user.user_id)
        .await?;

    Ok(Json(SessionListDto {
        sessions,
        current_family_id: user.session_id,
    }))
}

#[utoipa::path(
    delete,
    path = "/auth/sessions/{family_id}",
    tag = "internal",
    params(("family_id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn revoke_session(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(family_id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let ended = AuthService::from_state(&state)
        .end_session(user.user_id, family_id, &client)
        .await?;

    if !ended {
        return Err(AppError::not_found("Session not found."));
    }

    Ok(StatusCode::NO_CONTENT)
}
