use super::{
    dto::*,
    service::{AccountActionService, ActiveAccountAction},
};
use crate::{
    auth::service::AuthService,
    common::{
        account::{
            ChangeEmailDto, ChangePasswordDto, FinishRegistrationDto, MfaCodeDto, MfaSetupDto,
            PasskeyChallengeDto, PasskeyReauthDto, PasskeyRegistrationDto, PasskeySummary,
            PasswordReauthDto, RecoveryCodesDto, RequestEmailChangeDto, SecondFactorProof,
            SetPasswordDto,
        },
        client::ClientInfo,
        extractors::{AccountActionCaller, AuthUser, ValidatedJson},
    },
    error::{AppError, AppResult},
    mfa::service::MfaService,
    oauth::{
        provider::Provider,
        service::{OAuthIntent, OAuthService, ProviderUse},
    },
    passkeys::service::{PasskeyName, PasskeyService},
    reauth::service::ReauthService,
    state::AppState,
};
use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
    response::Redirect,
};
use axum_extra::extract::CookieJar;

/// Where the auth client explains that the link of an account action was
/// used or expired.
const EXPIRED_PAGE: &str = "/account/expired";

/// The link the API asked for: the page of the action, for the user and
/// session the API acts for.
#[utoipa::path(
    post,
    path = "/account-actions",
    tag = "internal",
    request_body = StartAccountActionDto,
    responses((status = 200, body = AccountActionLinkDto)),
)]
pub async fn start_account_action(
    State(state): State<AppState>,
    user: AuthUser,
    Json(dto): Json<StartAccountActionDto>,
) -> AppResult<Json<AccountActionLinkDto>> {
    let url = AccountActionService::from_state(&state)
        .start(&user, dto.action, &dto.return_url)
        .await?;

    Ok(Json(AccountActionLinkDto { url }))
}

const ALLOWED_THEMES: &[&str] = &["system", "light", "dark"];
const ALLOWED_LANGS: &[&str] = &["de", "en", "es", "fr", "tr"];
const ALLOWED_INTENTS: &[&str] = &[
    "delete-account",
    "remove-password",
    "data-export",
    "deactivate-mfa",
    "unlink-google",
    "unlink-apple",
    "remove-passkey",
];

/// Appends allowlisted UI display hints (`theme`, `lang`, and `intent` on
/// confirm actions) so the auth client matches the app without flashing.
fn with_display_hints(path: &str, query: &OpenAccountActionQuery, include_intent: bool) -> String {
    let mut params: Vec<(&str, &str)> = Vec::new();
    if let Some(theme) = query
        .theme
        .as_deref()
        .filter(|v| ALLOWED_THEMES.contains(v))
    {
        params.push(("theme", theme));
    }
    if let Some(lang) = query.lang.as_deref().filter(|v| ALLOWED_LANGS.contains(v)) {
        params.push(("lang", lang));
    }
    if include_intent
        && let Some(intent) = query
            .intent
            .as_deref()
            .filter(|v| ALLOWED_INTENTS.contains(v))
    {
        params.push(("intent", intent));
    }
    if params.is_empty() {
        return path.to_owned();
    }
    let search = params
        .into_iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("&");
    format!("{path}?{search}")
}

/// Redeems the ticket of the link once, for this browser, and opens the
/// action's page without the ticket in its address.
#[utoipa::path(
    get,
    path = "/auth/account-action",
    tag = "account-action",
    params(OpenAccountActionQuery),
    responses((status = 303, description = "Redirect to the action's page")),
)]
pub async fn open_account_action(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<OpenAccountActionQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    let opened = AccountActionService::from_state(&state)
        .open(jar, &query.ticket)
        .await?;

    Ok(match opened {
        Some((jar, action)) => {
            let target = with_display_hints(
                &format!("/account/{}", action.as_str()),
                &query,
                action == AccountAction::Confirm,
            );
            (jar, Redirect::to(&target))
        }
        None => {
            let target = with_display_hints(EXPIRED_PAGE, &query, false);
            (CookieJar::new(), Redirect::to(&target))
        }
    })
}

#[utoipa::path(
    get,
    path = "/auth/account-action/state",
    tag = "account-action",
    responses((status = 200, body = AccountActionStateDto)),
)]
pub async fn get_account_action(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<Json<AccountActionStateDto>> {
    Ok(Json(
        AccountActionService::from_state(&state)
            .describe(&active)
            .await?,
    ))
}

/// Ends the action, done or cancelled, and says where its outcome goes.
#[utoipa::path(
    post,
    path = "/auth/account-action/exit",
    tag = "account-action",
    request_body = ExitAccountActionDto,
    responses((status = 200, body = AccountActionExitDto)),
)]
pub async fn exit_account_action(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    Json(dto): Json<ExitAccountActionDto>,
) -> AppResult<Json<AccountActionExitDto>> {
    Ok(Json(
        AccountActionService::from_state(&state)
            .exit(&active, dto.outcome)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/auth/account-action/confirm/password",
    tag = "account-action",
    request_body = PasswordReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_password(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<PasswordReauthDto>,
) -> AppResult<StatusCode> {
    ReauthService::from_state(&state)
        .with_password(
            &active.user,
            dto.password,
            dto.second_factor.as_ref(),
            &client,
        )
        .await?;
    AccountActionService::from_state(&state)
        .confirmed(&active)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/auth/account-action/confirm/passkey/start",
    tag = "account-action",
    responses((status = 200, body = PasskeyChallengeDto)),
)]
pub async fn start_passkey_confirmation(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<Json<PasskeyChallengeDto>> {
    let (challenge_id, options) = ReauthService::from_state(&state)
        .start_passkey(&active.user)
        .await?;

    Ok(Json(PasskeyChallengeDto {
        challenge_id,
        options,
    }))
}

#[utoipa::path(
    post,
    path = "/auth/account-action/confirm/passkey/finish",
    tag = "account-action",
    request_body = PasskeyReauthDto,
    responses((status = 204)),
)]
pub async fn confirm_with_passkey(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    Json(dto): Json<PasskeyReauthDto>,
) -> AppResult<StatusCode> {
    ReauthService::from_state(&state)
        .finish_passkey(&active.user, dto.challenge_id, &dto.credential, &client)
        .await?;
    AccountActionService::from_state(&state)
        .confirmed(&active)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Sends the browser to Google to confirm who the user is; it returns to
/// the action's page.
#[utoipa::path(
    get,
    path = "/auth/account-action/confirm/google",
    tag = "account-action",
    responses((status = 307, description = "Redirect to Google")),
)]
pub async fn confirm_with_google(
    State(state): State<AppState>,
    jar: CookieJar,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<(CookieJar, Redirect)> {
    to_provider(&state, jar, &active, Provider::Google, ProviderUse::Confirm)
}

/// Sends the browser to Apple to confirm who the user is; it returns to the
/// action's page.
#[utoipa::path(
    get,
    path = "/auth/account-action/confirm/apple",
    tag = "account-action",
    responses((status = 307, description = "Redirect to Apple")),
)]
pub async fn confirm_with_apple(
    State(state): State<AppState>,
    jar: CookieJar,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<(CookieJar, Redirect)> {
    to_provider(&state, jar, &active, Provider::Apple, ProviderUse::Confirm)
}

/// The second factor of an account that Google or Apple just confirmed.
#[utoipa::path(
    post,
    path = "/auth/account-action/confirm/second-factor",
    tag = "account-action",
    request_body = SecondFactorProof,
    responses((status = 204)),
)]
pub async fn confirm_second_factor(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(proof): ValidatedJson<SecondFactorProof>,
) -> AppResult<StatusCode> {
    let Some(provider) = active.second_factor_due_after() else {
        return Err(AppError::ReauthRequired);
    };

    ReauthService::from_state(&state)
        .finish_federated(&active.user, provider, &proof, &client)
        .await?;
    AccountActionService::from_state(&state)
        .confirmed(&active)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Every other session ends; this one continues.
#[utoipa::path(
    post,
    path = "/auth/account-action/password",
    tag = "account-action",
    request_body = ChangePasswordDto,
    responses((status = 204)),
)]
pub async fn change_password(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ChangePasswordDto>,
) -> AppResult<StatusCode> {
    active.require(AccountAction::Password)?;

    AuthService::from_state(&state)
        .change_password(
            active.user.user_id,
            active.user.session_id,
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
    path = "/auth/account-action/password/code",
    tag = "account-action",
    responses((status = 204)),
)]
pub async fn request_password_setup_code(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<StatusCode> {
    active.require(AccountAction::Password)?;

    AuthService::from_state(&state)
        .request_password_setup_code(active.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Every other session ends; this one continues.
#[utoipa::path(
    post,
    path = "/auth/account-action/password/first",
    tag = "account-action",
    request_body = SetPasswordDto,
    responses((status = 204)),
)]
pub async fn set_first_password(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<SetPasswordDto>,
) -> AppResult<StatusCode> {
    active.require(AccountAction::Password)?;

    AuthService::from_state(&state)
        .set_initial_password(
            active.user.user_id,
            active.user.session_id,
            &dto.code,
            dto.new_password,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Mails a code to the new address. A new address is a way into the account,
/// so this needs a confirmed session. An address that already has an account
/// is answered the same way.
#[utoipa::path(
    post,
    path = "/auth/account-action/email/code",
    tag = "account-action",
    request_body = RequestEmailChangeDto,
    responses((status = 204)),
)]
pub async fn request_email_change_code(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    ValidatedJson(dto): ValidatedJson<RequestEmailChangeDto>,
) -> AppResult<StatusCode> {
    active.require(AccountAction::Email)?;
    active.require_recent_sign_in()?;

    AuthService::from_state(&state)
        .request_email_change(active.user.user_id, active.user.session_id, &dto.email)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Only a code asked for in this session changes the address, which already
/// needed a confirmed session. Sessions and sign-in methods stay.
#[utoipa::path(
    post,
    path = "/auth/account-action/email",
    tag = "account-action",
    request_body = ChangeEmailDto,
    responses((status = 204)),
)]
pub async fn change_email(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<ChangeEmailDto>,
) -> AppResult<StatusCode> {
    active.require(AccountAction::Email)?;

    AuthService::from_state(&state)
        .change_email(
            active.user.user_id,
            active.user.session_id,
            &dto.email,
            &dto.code,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Shows a new secret, so it needs a confirmed session: otherwise a stolen
/// session could tie the account to the thief's authenticator.
#[utoipa::path(
    post,
    path = "/auth/account-action/two-factor/setup",
    tag = "account-action",
    responses((status = 200, body = MfaSetupDto)),
)]
pub async fn set_up_two_factor(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<Json<MfaSetupDto>> {
    active.require(AccountAction::TwoFactor)?;
    active.require_recent_sign_in()?;

    Ok(Json(
        MfaService::from_state(&state)
            .setup(active.user.user_id)
            .await?,
    ))
}

/// Only a secret from a recent setup can be turned on, which already needed
/// a confirmed session. Every other session ends.
#[utoipa::path(
    post,
    path = "/auth/account-action/two-factor/activate",
    tag = "account-action",
    request_body = MfaCodeDto,
    responses((status = 200, body = RecoveryCodesDto)),
)]
pub async fn turn_on_two_factor(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<MfaCodeDto>,
) -> AppResult<Json<RecoveryCodesDto>> {
    active.require(AccountAction::TwoFactor)?;

    Ok(Json(
        MfaService::from_state(&state)
            .activate(
                active.user.user_id,
                active.user.session_id,
                &dto.code,
                &client,
            )
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/auth/account-action/recovery-codes",
    tag = "account-action",
    responses((status = 200, body = RecoveryCodesDto)),
)]
pub async fn replace_recovery_codes(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
) -> AppResult<Json<RecoveryCodesDto>> {
    active.require(AccountAction::RecoveryCodes)?;
    active.require_recent_sign_in()?;

    Ok(Json(
        MfaService::from_state(&state)
            .regenerate_recovery_codes(active.user.user_id, &client)
            .await?,
    ))
}

/// A new passkey is a lasting way in, so adding one needs a confirmed
/// session: otherwise a stolen session could outlive its own revocation.
/// Finishing only redeems the registration started here.
#[utoipa::path(
    post,
    path = "/auth/account-action/passkey/start",
    tag = "account-action",
    responses((status = 200, body = PasskeyRegistrationDto)),
)]
pub async fn start_passkey_registration(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<Json<PasskeyRegistrationDto>> {
    active.require(AccountAction::Passkey)?;
    active.require_recent_sign_in()?;

    let options = PasskeyService::from_state(&state)
        .start_registration(active.user.user_id)
        .await?;

    Ok(Json(PasskeyRegistrationDto { options }))
}

#[utoipa::path(
    post,
    path = "/auth/account-action/passkey/finish",
    tag = "account-action",
    request_body = FinishRegistrationDto,
    responses((status = 201, body = PasskeySummary)),
)]
pub async fn finish_passkey_registration(
    State(state): State<AppState>,
    AccountActionCaller(active): AccountActionCaller,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<FinishRegistrationDto>,
) -> AppResult<(StatusCode, Json<PasskeySummary>)> {
    active.require(AccountAction::Passkey)?;
    let name = PasskeyName::parse(&dto.name)?;

    let passkey = PasskeyService::from_state(&state)
        .finish_registration(active.user.user_id, name, &dto.credential, &client)
        .await?;

    Ok((StatusCode::CREATED, Json(passkey)))
}

/// A linked Google account is a lasting way in, so it needs a confirmed
/// session. The browser returns to the action's page.
#[utoipa::path(
    get,
    path = "/auth/account-action/google/link",
    tag = "account-action",
    responses((status = 307, description = "Redirect to Google")),
)]
pub async fn link_google(
    State(state): State<AppState>,
    jar: CookieJar,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<(CookieJar, Redirect)> {
    to_link(&state, jar, &active, Provider::Google)
}

/// Links an Apple Account, as for Google.
#[utoipa::path(
    get,
    path = "/auth/account-action/apple/link",
    tag = "account-action",
    responses((status = 307, description = "Redirect to Apple")),
)]
pub async fn link_apple(
    State(state): State<AppState>,
    jar: CookieJar,
    AccountActionCaller(active): AccountActionCaller,
) -> AppResult<(CookieJar, Redirect)> {
    to_link(&state, jar, &active, Provider::Apple)
}

fn to_link(
    state: &AppState,
    jar: CookieJar,
    active: &ActiveAccountAction,
    provider: Provider,
) -> AppResult<(CookieJar, Redirect)> {
    active.require(provider.link_action())?;
    active.require_recent_sign_in()?;

    to_provider(state, jar, active, provider, ProviderUse::Link)
}

fn to_provider(
    state: &AppState,
    jar: CookieJar,
    active: &ActiveAccountAction,
    provider: Provider,
    step: ProviderUse,
) -> AppResult<(CookieJar, Redirect)> {
    let (url, state_cookie) = OAuthService::from_state(state).build_auth_url(
        provider,
        OAuthIntent::AccountAction {
            action_id: active.id,
            action: active.action,
            step,
        },
    )?;

    Ok((jar.add(state_cookie), Redirect::temporary(&url)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forwards_only_allowlisted_display_hints() {
        let valid = OpenAccountActionQuery {
            ticket: "t".into(),
            theme: Some("dark".into()),
            lang: Some("de".into()),
            intent: Some("delete-account".into()),
        };
        assert_eq!(
            with_display_hints("/account/confirm", &valid, true),
            "/account/confirm?theme=dark&lang=de&intent=delete-account"
        );
        assert_eq!(
            with_display_hints("/account/password", &valid, false),
            "/account/password?theme=dark&lang=de"
        );

        let invalid = OpenAccountActionQuery {
            ticket: "t".into(),
            theme: Some("evil".into()),
            lang: Some("xx".into()),
            intent: Some("drop-tables".into()),
        };
        assert_eq!(
            with_display_hints("/account/confirm", &invalid, true),
            "/account/confirm"
        );
    }
}
