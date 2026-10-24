use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthUser, ValidatedJson},
        path_params::IdPath,
    },
    error::{AppError, AppResult},
    group::service::leave_all_groups,
    identity::{client::OnBehalf, users, web_session},
    realtime::event::{AccountTopic, AdminUserTopic, GroupTopic, Notice, publish},
    security_settings::dto::{
        ChangePasswordDto, FinishRegistrationDto, GoogleAuthUrlDto, LinkedProviderDto, MfaCodeDto,
        MfaSetupDto, MfaStatusDto, PasskeyChallengeDto, PasskeyList, PasskeyReauthDto,
        PasskeyRegistrationDto, PasskeySummary, PasswordReauthDto, ReauthStatus, RecoveryCodesDto,
        RenamePasskeyDto, SecondFactorProof, SessionListDto, SetPasswordDto, SignInMethods,
    },
    state::AppState,
    user::standing::is_superadmin,
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use axum_extra::extract::CookieJar;
use reqwest::Method;
use uuid::Uuid;

/// The request, passed on to the authorization server for this user.
struct Forward<'a> {
    state: &'a AppState,
    user: &'a AuthUser,
    client: &'a ClientInfo,
}

impl<'a> Forward<'a> {
    fn new(state: &'a AppState, user: &'a AuthUser, client: &'a ClientInfo) -> Self {
        Self {
            state,
            user,
            client,
        }
    }

    fn on_behalf(&self) -> OnBehalf<'a> {
        OnBehalf {
            user_id: self.user.user_id,
            session_id: self.user.session_id,
            client: self.client,
        }
    }

    async fn get<R: serde::de::DeserializeOwned>(&self, path: &str) -> AppResult<R> {
        self.state
            .auth_server
            .call::<(), R>(Method::GET, path, Some(self.on_behalf()), None)
            .await
    }

    async fn call<B, R>(&self, method: Method, path: &str, body: Option<&B>) -> AppResult<R>
    where
        B: serde::Serialize,
        R: serde::de::DeserializeOwned,
    {
        self.state
            .auth_server
            .call(method, path, Some(self.on_behalf()), body)
            .await
    }

    async fn execute<B: serde::Serialize>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
    ) -> AppResult<()> {
        self.state
            .auth_server
            .execute(method, path, Some(self.on_behalf()), body)
            .await
    }

    /// The sign-in methods, second factors and sessions show on every
    /// device, and an ended session's event stream closes with the notice.
    async fn security_changed(&self) -> AppResult<()> {
        publish(
            &self.state.db,
            [
                Notice::account(self.user.user_id, AccountTopic::Security),
                Notice::admin_user(self.user.user_id, AdminUserTopic::Sessions),
            ],
        )
        .await?;
        Ok(())
    }

    /// The authorization server ended every other session of the user after
    /// a change of how the account signs in; the web sessions follow.
    async fn other_sessions_ended(&self) -> AppResult<()> {
        web_session::end_for_user(
            &self.state.db,
            self.user.user_id,
            Some(self.user.session_id),
        )
        .await?;
        self.security_changed().await
    }
}

#[utoipa::path(
    get,
    path = "/auth/sign-in-methods",
    tag = "auth",
    responses((status = 200, body = SignInMethods)),
)]
pub async fn get_sign_in_methods(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<SignInMethods>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/auth/sign-in-methods")
            .await?,
    ))
}

/// Every other session ends; this one continues.
#[utoipa::path(
    post,
    path = "/auth/change-password",
    tag = "auth",
    request_body = ChangePasswordDto,
    responses((status = 204)),
)]
pub async fn change_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ChangePasswordDto>,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute(Method::POST, "/auth/change-password", Some(&dto))
        .await?;
    forward.other_sessions_ended().await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Mails the code that lets a passwordless account set its first password.
#[utoipa::path(
    post,
    path = "/auth/set-password/code",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn request_password_setup_code(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    Forward::new(&state, &user, &client)
        .execute::<()>(Method::POST, "/auth/set-password/code", None)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/set-password",
    tag = "auth",
    request_body = SetPasswordDto,
    responses((status = 204)),
)]
pub async fn set_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<SetPasswordDto>,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute(Method::POST, "/auth/set-password", Some(&dto))
        .await?;
    forward.other_sessions_ended().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/auth/password",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn remove_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::DELETE, "/auth/password", None)
        .await?;
    forward.other_sessions_ended().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/logout-all",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn logout_all(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    jar: CookieJar,
) -> AppResult<(CookieJar, StatusCode)> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::POST, "/auth/logout-all", None)
        .await?;
    web_session::end_for_user(&state.db, user.user_id, None).await?;
    forward.security_changed().await?;

    Ok((jar.add(web_session::removal()), StatusCode::NO_CONTENT))
}

#[utoipa::path(
    post,
    path = "/auth/logout-others",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn logout_all_others(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::POST, "/auth/logout-others", None)
        .await?;
    forward.other_sessions_ended().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/auth/sessions",
    tag = "auth",
    responses((status = 200, body = SessionListDto)),
)]
pub async fn list_sessions(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<SessionListDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/auth/sessions")
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/auth/sessions/{family_id}",
    tag = "auth",
    params(("family_id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn revoke_session(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(family_id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::DELETE, &format!("/auth/sessions/{family_id}"), None)
        .await?;
    web_session::end_family(&state.db, user.user_id, family_id).await?;
    forward.security_changed().await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Deletes the account. Groups the user owns have to go to someone else or
/// be deleted first; superadmins cannot delete their own account.
#[utoipa::path(
    delete,
    path = "/auth/me",
    tag = "auth",
    responses((status = 204)),
)]
pub async fn delete_me(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    jar: CookieJar,
) -> AppResult<(CookieJar, StatusCode)> {
    if is_superadmin(&state.db, user.user_id).await? {
        return Err(AppError::Forbidden(
            "Admin accounts cannot be deleted.".into(),
        ));
    }

    let owns_group = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM groups WHERE owner_id = $1) AS "owns!""#,
        user.user_id
    )
    .fetch_one(&state.db)
    .await?;
    if owns_group {
        return Err(AppError::BadRequest(
            "You own at least one group. Transfer or delete the group before deleting your account.".into(),
        ));
    }

    // The account goes first: once it is gone nobody can sign in to it, so
    // whatever happens to the data after, it belongs to nobody.
    Forward::new(&state, &user, &client)
        .execute::<()>(Method::DELETE, "/auth/me", None)
        .await?;

    let mut tx = state.db.begin().await?;
    let groups = leave_all_groups(&mut tx, user.user_id).await?;
    users::forget(&mut tx, user.user_id).await?;

    let notices = [Notice::account(user.user_id, AccountTopic::Security)]
        .into_iter()
        .chain(
            groups
                .into_iter()
                .map(|group| Notice::group(group, GroupTopic::Members)),
        )
        .chain(Notice::admin_memberships());
    publish(&mut *tx, notices).await?;
    tx.commit().await?;

    Ok((jar.add(web_session::removal()), StatusCode::NO_CONTENT))
}

#[utoipa::path(
    get,
    path = "/mfa/status",
    tag = "mfa",
    responses((status = 200, body = MfaStatusDto)),
)]
pub async fn get_mfa_status(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<MfaStatusDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/mfa/status")
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/mfa/setup",
    tag = "mfa",
    responses((status = 200, body = MfaSetupDto)),
)]
pub async fn setup_mfa(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<MfaSetupDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .call::<(), _>(Method::POST, "/mfa/setup", None)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/mfa/activate",
    tag = "mfa",
    request_body = MfaCodeDto,
    responses((status = 200, body = RecoveryCodesDto)),
)]
pub async fn activate_mfa(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<MfaCodeDto>,
) -> AppResult<Json<RecoveryCodesDto>> {
    let forward = Forward::new(&state, &user, &client);
    let codes = forward
        .call(Method::POST, "/mfa/activate", Some(&dto))
        .await?;
    forward.other_sessions_ended().await?;

    Ok(Json(codes))
}

#[utoipa::path(
    post,
    path = "/mfa/deactivate",
    tag = "mfa",
    responses((status = 204)),
)]
pub async fn deactivate_mfa(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::POST, "/mfa/deactivate", None)
        .await?;
    forward.other_sessions_ended().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/mfa/recovery-codes",
    tag = "mfa",
    responses((status = 200, body = RecoveryCodesDto)),
)]
pub async fn regenerate_recovery_codes(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<RecoveryCodesDto>> {
    let forward = Forward::new(&state, &user, &client);
    let codes = forward
        .call::<(), _>(Method::POST, "/mfa/recovery-codes", None)
        .await?;
    forward.security_changed().await?;

    Ok(Json(codes))
}

#[utoipa::path(
    get,
    path = "/passkeys",
    tag = "passkeys",
    responses((status = 200, body = PasskeyList)),
)]
pub async fn list_passkeys(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<PasskeyList>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/passkeys")
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/passkeys/registration/start",
    tag = "passkeys",
    responses((status = 200, body = PasskeyRegistrationDto)),
)]
pub async fn start_passkey_registration(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<PasskeyRegistrationDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .call::<(), _>(Method::POST, "/passkeys/registration/start", None)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/passkeys/registration/finish",
    tag = "passkeys",
    request_body = FinishRegistrationDto,
    responses((status = 201, body = PasskeySummary)),
)]
pub async fn finish_passkey_registration(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<FinishRegistrationDto>,
) -> AppResult<(StatusCode, Json<PasskeySummary>)> {
    let forward = Forward::new(&state, &user, &client);
    let passkey = forward
        .call(Method::POST, "/passkeys/registration/finish", Some(&dto))
        .await?;
    forward.security_changed().await?;

    Ok((StatusCode::CREATED, Json(passkey)))
}

#[utoipa::path(
    patch,
    path = "/passkeys/{id}",
    tag = "passkeys",
    params(IdPath),
    request_body = RenamePasskeyDto,
    responses((status = 204)),
)]
pub async fn rename_passkey(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(path): Path<IdPath>,
    ValidatedJson(dto): ValidatedJson<RenamePasskeyDto>,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute(Method::PATCH, &format!("/passkeys/{}", path.id), Some(&dto))
        .await?;
    forward.security_changed().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/passkeys/{id}",
    tag = "passkeys",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn remove_passkey(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(path): Path<IdPath>,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::DELETE, &format!("/passkeys/{}", path.id), None)
        .await?;
    forward.security_changed().await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The link the browser follows to link a Google account. The round trip
/// runs through the authorization server and returns to the settings.
#[utoipa::path(
    post,
    path = "/auth/google/link/start",
    tag = "oauth",
    responses((status = 200, body = GoogleAuthUrlDto)),
)]
pub async fn start_google_link(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<GoogleAuthUrlDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .call::<(), _>(Method::POST, "/auth/google/link/start", None)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/auth/google/unlink",
    tag = "oauth",
    responses((status = 204)),
)]
pub async fn unlink_google_account(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    let forward = Forward::new(&state, &user, &client);
    forward
        .execute::<()>(Method::DELETE, "/auth/google/unlink", None)
        .await?;
    forward.security_changed().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/auth/providers",
    tag = "oauth",
    responses((status = 200, body = Vec<LinkedProviderDto>)),
)]
pub async fn get_linked_providers(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<Vec<LinkedProviderDto>>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/auth/providers")
            .await?,
    ))
}

/// How the user can confirm who they are, and until when a confirmation
/// still counts.
#[utoipa::path(
    get,
    path = "/auth/reauth",
    tag = "reauth",
    responses((status = 200, body = ReauthStatus)),
)]
pub async fn get_reauth_status(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<ReauthStatus>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .get("/auth/reauth")
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/password",
    tag = "reauth",
    request_body = PasswordReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_password(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<PasswordReauthDto>,
) -> AppResult<StatusCode> {
    Forward::new(&state, &user, &client)
        .execute(Method::POST, "/auth/reauth/password", Some(&dto))
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/reauth/passkey/start",
    tag = "reauth",
    responses((status = 200, body = PasskeyChallengeDto)),
)]
pub async fn start_passkey_reauth(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<PasskeyChallengeDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .call::<(), _>(Method::POST, "/auth/reauth/passkey/start", None)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/passkey/finish",
    tag = "reauth",
    request_body = PasskeyReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_passkey(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Json(dto): Json<PasskeyReauthDto>,
) -> AppResult<StatusCode> {
    Forward::new(&state, &user, &client)
        .execute(Method::POST, "/auth/reauth/passkey/finish", Some(&dto))
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The link the browser follows to confirm with Google.
#[utoipa::path(
    post,
    path = "/auth/reauth/google/start",
    tag = "reauth",
    responses((status = 200, body = GoogleAuthUrlDto)),
)]
pub async fn start_google_reauth(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<GoogleAuthUrlDto>> {
    Ok(Json(
        Forward::new(&state, &user, &client)
            .call::<(), _>(Method::POST, "/auth/reauth/google/start", None)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/auth/reauth/google/second-factor",
    tag = "reauth",
    request_body = SecondFactorProof,
    responses((status = 204)),
)]
pub async fn confirm_google_second_factor(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    ValidatedJson(proof): ValidatedJson<SecondFactorProof>,
) -> AppResult<StatusCode> {
    Forward::new(&state, &user, &client)
        .execute(
            Method::POST,
            "/auth/reauth/google/second-factor",
            Some(&proof),
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
