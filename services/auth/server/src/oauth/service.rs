use super::{
    apple,
    dto::{OAuthCallbackQuery, PendingProviderSignUpDto},
    provider::Provider,
};
use crate::{
    account_actions::{dto::AccountAction, service::AccountActionService},
    auth::{
        access, security_notice,
        service::{AuthService, LoginResult},
        sign_in_methods,
    },
    common::{
        account::LinkedProviderDto,
        client::ClientInfo,
        jwt::{hs256_validation, now_secs},
        locale::Locale,
    },
    config::{AppleSignInConfig, Config, OAUTH_PENDING_COOKIE, OAUTH_STATE_COOKIE},
    error::{AppError, AppResult, AuthFailure},
    reauth::service::{FederatedReauth, ReauthService},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use axum_extra::extract::{CookieJar, cookie::Cookie, cookie::SameSite};
use cookie::time::Duration;
use serde_json::json;
use sqlx::PgPool;
use std::sync::Arc;
use uuid::Uuid;

/// The cookie and the JWT inside it expire together.
const STATE_COOKIE_TTL_MINS: i64 = 10;
const PENDING_COOKIE_TTL_MINS: i64 = 15;
const STATE_COOKIE_TTL_SECS: u64 = STATE_COOKIE_TTL_MINS as u64 * 60;
const PENDING_COOKIE_TTL_SECS: u64 = PENDING_COOKIE_TTL_MINS as u64 * 60;

/// Query parameter under which the frontend reads the result of a sign-in.
/// The provider it came from is under `provider`; the page of an account
/// action reads its result under the provider's name (`google`, `apple`).
const LOGIN_RESULT_PARAM: &str = "auth";

const ACCOUNT_TAKEN_CONSTRAINT: &str = "oauth_accounts_provider_provider_user_id_key";
const PROVIDER_ALREADY_LINKED_CONSTRAINT: &str = "oauth_accounts_user_id_provider_key";

/// Why the user went to Google or Apple. It travels inside the signed state
/// cookie, so only the browser that started the round trip can complete it.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(tag = "intent", rename_all = "snake_case")]
pub enum OAuthIntent {
    /// Signs in at the auth client, or starts a sign-up when neither the
    /// provider's account nor its email is known. `request` is the
    /// authorization request the sign-in is for.
    Login { request: Option<Uuid> },
    /// Confirms who the user is, or links the provider, on the page of an
    /// account action, which names the user and the session.
    AccountAction {
        action_id: Uuid,
        action: AccountAction,
        step: ProviderUse,
    },
}

/// What the provider is asked for on the page of an account action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderUse {
    /// Confirms who the user is with the provider's account linked to them.
    Confirm,
    /// Links the provider's account as a way to sign in.
    Link,
}

/// Where a round trip reports its result.
enum ResultPage {
    /// The auth client's sign-in.
    Login,
    /// The page of an account action.
    AccountAction(AccountAction),
}

impl OAuthIntent {
    fn result_page(&self) -> ResultPage {
        match self {
            Self::Login { .. } => ResultPage::Login,
            Self::AccountAction { action, .. } => ResultPage::AccountAction(*action),
        }
    }
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
struct OAuthStateClaims {
    state: String,
    nonce: String,
    /// The provider the round trip went to, so its answer counts only at
    /// that provider's callback.
    provider: Provider,
    #[serde(flatten)]
    intent: OAuthIntent,
    purpose: String,
    iat: u64,
    exp: u64,
}

/// Who the provider vouched for.
struct ProviderProfile {
    subject: String,
    email: String,
    /// Apple made the address up to hide the user's own.
    email_hidden: bool,
}

/// The part of a token endpoint's answer this server reads.
#[derive(serde::Deserialize)]
struct TokenResponse {
    id_token: String,
}

/// The claims of an ID token this server reads. Google and Apple both send
/// `email_verified`, only Apple `is_private_email`.
#[derive(serde::Deserialize)]
struct IdTokenClaims {
    iss: String,
    aud: String,
    sub: String,
    exp: i64,
    email: Option<String>,
    email_verified: Option<BoolClaim>,
    is_private_email: Option<BoolClaim>,
    nonce: Option<String>,
}

/// Apple sends its flags sometimes as the string `"true"`.
#[derive(serde::Deserialize)]
#[serde(untagged)]
enum BoolClaim {
    Flag(bool),
    Text(String),
}

impl BoolClaim {
    fn is_true(&self) -> bool {
        match self {
            Self::Flag(flag) => *flag,
            Self::Text(text) => text == "true",
        }
    }
}

/// How a provider's account came to be linked, as the security log records
/// it.
#[derive(Debug, Clone, Copy)]
enum LinkVia {
    /// The user linked it in their account settings.
    Settings,
    /// A sign-in with the provider matched the account's email and linked it.
    SignIn,
}

impl LinkVia {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Settings => "settings",
            Self::SignIn => "sign_in",
        }
    }
}

enum LinkError {
    /// The provider's account is linked to another Olauda account.
    AccountTaken,
    /// The Olauda account already has another account of the provider.
    ProviderAlreadyLinked,
    Database(sqlx::Error),
}

impl LinkError {
    fn reason(&self) -> &'static str {
        match self {
            Self::AccountTaken => "account_taken",
            Self::ProviderAlreadyLinked => "provider_already_linked",
            Self::Database(_) => "server_error",
        }
    }
}

impl From<sqlx::Error> for LinkError {
    fn from(e: sqlx::Error) -> Self {
        match e.as_database_error().and_then(|db| db.constraint()) {
            Some(ACCOUNT_TAKEN_CONSTRAINT) => Self::AccountTaken,
            Some(PROVIDER_ALREADY_LINKED_CONSTRAINT) => Self::ProviderAlreadyLinked,
            _ => Self::Database(e),
        }
    }
}

/// The identity a callback verified for a sign-up, kept in the pending
/// cookie until the user accepted the terms.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct OAuthPendingClaims {
    pub provider: Provider,
    pub subject: String,
    pub email: String,
    pub email_hidden: bool,
    pub iat: u64,
    pub exp: u64,
}

impl From<OAuthPendingClaims> for PendingProviderSignUpDto {
    fn from(pending: OAuthPendingClaims) -> Self {
        Self {
            provider: pending.provider,
            email: (!pending.email_hidden).then_some(pending.email),
        }
    }
}

pub struct OAuthService {
    db: PgPool,
    config: Arc<Config>,
    http: reqwest::Client,
    state: AppState,
}

impl OAuthService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            config: s.config.clone(),
            http: s.http.clone(),
            state: s.clone(),
        }
    }

    /// The URL to send the browser to, and the state cookie to set before.
    pub fn build_auth_url(
        &self,
        provider: Provider,
        intent: OAuthIntent,
    ) -> AppResult<(String, Cookie<'static>)> {
        let state_val = hex::encode(rand::random::<[u8; 32]>());
        let nonce = hex::encode(rand::random::<[u8; 32]>());
        let client_id = self.client_id(provider)?;

        let token = self.sign_state_cookie(&state_val, &nonce, provider, intent)?;
        let c = self.state_cookie(token, Duration::minutes(STATE_COOKIE_TTL_MINS));

        let redirect = self.config.oauth_redirect_uri(provider);
        let params = [
            ("client_id", client_id),
            ("redirect_uri", redirect.as_str()),
            ("response_type", "code"),
            ("state", &state_val),
            ("nonce", &nonce),
        ]
        .into_iter()
        .chain(provider.extra_authorization_params().iter().copied());
        let url = format!(
            "{}?{}",
            provider.authorization_endpoint(),
            params
                .map(|(k, v)| format!("{k}={}", urlencoding::encode(v)))
                .collect::<Vec<_>>()
                .join("&")
        );

        Ok((url, c))
    }

    /// The client ID at the provider, which a deployment without the
    /// provider lacks.
    fn client_id(&self, provider: Provider) -> AppResult<&str> {
        match provider {
            Provider::Google => self.google_credentials().map(|(id, _)| id),
            Provider::Apple => self.apple().map(|apple| apple.client_id.as_str()),
        }
    }

    /// Google's client secret is stored; Apple's is signed for each request.
    fn client_secret(&self, provider: Provider) -> AppResult<String> {
        match provider {
            Provider::Google => self
                .google_credentials()
                .map(|(_, secret)| secret.to_owned()),
            Provider::Apple => apple::client_secret(self.apple()?),
        }
    }

    fn google_credentials(&self) -> AppResult<(&str, &str)> {
        match (
            self.config.google_client_id.as_deref(),
            self.config.google_client_secret.as_deref(),
        ) {
            (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty() => Ok((id, secret)),
            _ => Err(AppError::internal("Google sign-in is not configured")),
        }
    }

    fn apple(&self) -> AppResult<&AppleSignInConfig> {
        self.config
            .apple
            .as_ref()
            .ok_or_else(|| AppError::internal("Sign in with Apple is not configured"))
    }

    fn state_cookie(&self, value: String, max_age: Duration) -> Cookie<'static> {
        let mut c = Cookie::new(OAUTH_STATE_COOKIE, value);
        c.set_http_only(true);
        c.set_secure(true);
        c.set_path("/");
        c.set_same_site(SameSite::Lax);
        c.set_max_age(max_age);
        c
    }

    /// Finishes the round trip and drops its state cookie, whatever the
    /// outcome: a state is good for one callback only.
    pub async fn handle_callback(
        &self,
        provider: Provider,
        jar: CookieJar,
        answer: &OAuthCallbackQuery,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let (jar, url) = self.finish_round_trip(provider, jar, answer, client).await;
        (
            jar.add(self.state_cookie(String::new(), Duration::ZERO)),
            url,
        )
    }

    async fn finish_round_trip(
        &self,
        provider: Provider,
        jar: CookieJar,
        answer: &OAuthCallbackQuery,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let state_cookie = jar.get(OAUTH_STATE_COOKIE).map(|c| c.value().to_owned());
        let state_cookie = state_cookie.as_deref();
        let empty_jar = CookieJar::new();

        let Some(state_param) = answer.state.as_deref() else {
            return (
                empty_jar,
                self.error_url(&ResultPage::Login, provider, "invalid_request"),
            );
        };

        // The state is verified first so that every later result, including a
        // cancelled consent screen, reaches the page the flow started from.
        let state = match self.verify_state_cookie(state_cookie, state_param, provider) {
            Ok(s) => s,
            Err(_) => {
                return (
                    empty_jar,
                    self.error_url(&ResultPage::Login, provider, "invalid_state"),
                );
            }
        };

        let page = state.intent.result_page();

        // The callback is a navigation, which the auth client's check of
        // blocked networks lets through; it gets its answer as a result page.
        if client
            .ip
            .is_some_and(|ip| self.state.network_blocks.blocks(ip))
        {
            return (
                empty_jar,
                self.error_url(&page, provider, "network_blocked"),
            );
        }

        if let Some(error) = answer.error.as_deref() {
            let reason = if is_cancellation(error) {
                "access_denied"
            } else {
                "invalid_request"
            };
            return (empty_jar, self.error_url(&page, provider, reason));
        }

        let Some(code) = answer.code.as_deref() else {
            return (
                empty_jar,
                self.error_url(&page, provider, "invalid_request"),
            );
        };

        let id_token = match self.exchange_code(provider, code).await {
            Ok(t) => t,
            Err(e) => {
                tracing::warn!(provider = provider.as_str(), error = ?e, "Code exchange failed");
                return (
                    empty_jar,
                    self.error_url(&page, provider, "token_exchange_failed"),
                );
            }
        };

        let profile = match self.verify_id_token(provider, &id_token, &state.nonce) {
            Ok(p) => p,
            Err(_) => return (empty_jar, self.error_url(&page, provider, "token_invalid")),
        };

        match state.intent {
            OAuthIntent::Login { request } => {
                self.complete_login(provider, jar, request, &profile, client)
                    .await
            }
            OAuthIntent::AccountAction {
                action_id,
                action,
                step,
            } => {
                let result = self
                    .complete_account_action(provider, action_id, step, &profile, client)
                    .await;
                let page = ResultPage::AccountAction(action);
                let url = match result {
                    Ok(result) => self.account_action_url(action, provider, result, None),
                    Err(reason) => self.error_url(&page, provider, reason),
                };
                (empty_jar, url)
            }
        }
    }

    /// The result of a round trip from the page of an account action, or
    /// the reason it has none.
    async fn complete_account_action(
        &self,
        provider: Provider,
        action_id: Uuid,
        step: ProviderUse,
        profile: &ProviderProfile,
        client: &ClientInfo,
    ) -> Result<&'static str, &'static str> {
        let actions = AccountActionService::from_state(&self.state);
        let active = match actions.by_id(action_id).await {
            Ok(active) => active,
            Err(AppError::AccountActionExpired) => return Err("session_expired"),
            Err(e) => {
                tracing::error!(error = ?e, "Account action of a provider round trip unreadable");
                return Err("server_error");
            }
        };

        match step {
            ProviderUse::Confirm => {
                let confirmed = ReauthService::from_state(&self.state)
                    .with_provider(&active.user, provider, &profile.subject, client)
                    .await;
                match confirmed {
                    Ok(FederatedReauth::Confirmed) => match actions.confirmed(&active).await {
                        Ok(()) => Ok("confirmed"),
                        Err(_) => Err("server_error"),
                    },
                    Ok(FederatedReauth::SecondFactorPending) => {
                        match actions.await_second_factor(&active, provider).await {
                            Ok(()) => Ok("second-factor"),
                            Err(_) => Err("server_error"),
                        }
                    }
                    Err(AppError::Auth(_)) => Err("account_mismatch"),
                    Err(e) => {
                        tracing::error!(error = ?e, "Confirmation with a provider failed");
                        Err("server_error")
                    }
                }
            }
            ProviderUse::Link => {
                // Checked again here: the confirmation may have lapsed while
                // the user was at the provider.
                let allowed = active
                    .require(provider.link_action())
                    .and_then(|()| active.require_recent_sign_in());
                if allowed.is_err() {
                    return Err("session_expired");
                }
                self.complete_link(provider, active.user.user_id, profile, client)
                    .await
            }
        }
    }

    async fn complete_login(
        &self,
        provider: Provider,
        jar: CookieJar,
        request: Option<Uuid>,
        profile: &ProviderProfile,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let server_error = || {
            (
                CookieJar::new(),
                self.error_url(&ResultPage::Login, provider, "server_error"),
            )
        };

        let account = match self.resolve_account(provider, profile, client).await {
            Ok(Some(account)) => account,
            Ok(None) => {
                // Told now rather than after the sign-up form was filled in.
                if let Err(e) = access::ensure_registration_open(&self.db).await {
                    return self.login_failure(provider, &e);
                }
                return match self.sign_up_jar(jar, provider, profile) {
                    Ok(jar) => (
                        jar,
                        self.login_result_url("signup-required", provider, request),
                    ),
                    Err(_) => server_error(),
                };
            }
            Err(e) => {
                if let LinkError::Database(db_err) = &e {
                    tracing::error!(error = %db_err, provider = provider.as_str(), "failed to resolve provider account");
                }
                return (
                    CookieJar::new(),
                    self.error_url(&ResultPage::Login, provider, e.reason()),
                );
            }
        };

        let sign_in = self
            .auth()
            .complete_sign_in(
                jar,
                account.user_id,
                &account.email,
                account.mfa_required,
                provider.sign_in_method(),
                client,
            )
            .await;

        match sign_in {
            // Signed in: the authorization the sign-in was for goes on at once.
            Ok(LoginResult::Success(jar)) => match request {
                Some(request) => (
                    jar,
                    format!("{}/authorize/resume?request={request}", self.config.issuer),
                ),
                None => (jar, self.login_result_url("success", provider, None)),
            },
            Ok(LoginResult::MfaRequired(jar)) => {
                (jar, self.login_result_url("mfa-pending", provider, request))
            }
            Err(e) => self.login_failure(provider, &e),
        }
    }

    /// Paused sign-ups and a suspended account get their own reason, so the
    /// login page can say why instead of reporting a failure.
    fn login_failure(&self, provider: Provider, error: &AppError) -> (CookieJar, String) {
        let reason = match error {
            AppError::RegistrationPaused => "registration_paused",
            AppError::Auth(AuthFailure::AccountSuspended) => "account_suspended",
            _ => "server_error",
        };
        (
            CookieJar::new(),
            self.error_url(&ResultPage::Login, provider, reason),
        )
    }

    fn sign_up_jar(
        &self,
        jar: CookieJar,
        provider: Provider,
        profile: &ProviderProfile,
    ) -> AppResult<CookieJar> {
        let pending_token = self.sign_pending_cookie(provider, profile)?;
        Ok(jar.add(self.pending_cookie(pending_token, Duration::minutes(PENDING_COOKIE_TTL_MINS))))
    }

    /// Sent with a successful sign-up, so a finished flow cannot be repeated
    /// from the same browser.
    pub fn clear_pending_cookie(&self) -> Cookie<'static> {
        self.pending_cookie(String::new(), Duration::ZERO)
    }

    fn pending_cookie(&self, value: String, max_age: Duration) -> Cookie<'static> {
        let mut c = Cookie::new(OAUTH_PENDING_COOKIE, value);
        c.set_http_only(true);
        c.set_secure(true);
        c.set_path("/");
        c.set_same_site(SameSite::Lax);
        c.set_max_age(max_age);
        c
    }

    /// The identity a provider's callback verified for a sign-up, if the
    /// pending cookie has not expired.
    pub fn pending_sign_up(&self, token: Option<&str>) -> AppResult<OAuthPendingClaims> {
        token
            .and_then(|token| {
                decode_pending_claims(token, self.config.oauth_pending_jwt_secret.as_bytes())
            })
            .ok_or_else(authentication_failed)
    }

    /// The pending sign-up, if it came from that provider.
    pub fn verify_pending_cookie(
        &self,
        token: Option<&str>,
        provider: Provider,
    ) -> AppResult<OAuthPendingClaims> {
        let pending = self.pending_sign_up(token)?;
        if pending.provider != provider {
            return Err(authentication_failed());
        }
        Ok(pending)
    }

    fn auth(&self) -> AuthService {
        AuthService::from_state(&self.state)
    }

    /// Links by the provider's subject, so its email may differ from the
    /// account email: the signed-in session already proves who the user is.
    async fn complete_link(
        &self,
        provider: Provider,
        user_id: Uuid,
        profile: &ProviderProfile,
        client: &ClientInfo,
    ) -> Result<&'static str, &'static str> {
        let linked = self
            .link(provider, user_id, profile, LinkVia::Settings, client)
            .await;

        match linked {
            Ok(()) => {
                security_notice::notify(
                    &self.db,
                    &self.state.email,
                    user_id,
                    provider.linked_notice(),
                );
                Ok("linked")
            }
            Err(e) => {
                if let LinkError::Database(db_err) = &e {
                    tracing::error!(error = %db_err, provider = provider.as_str(), "failed to link provider account");
                }
                Err(e.reason())
            }
        }
    }

    async fn link(
        &self,
        provider: Provider,
        user_id: Uuid,
        profile: &ProviderProfile,
        via: LinkVia,
        client: &ClientInfo,
    ) -> Result<(), LinkError> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"INSERT INTO oauth_accounts (user_id, provider, provider_user_id, provider_email)
               VALUES ($1, $2, $3, $4)"#,
            user_id,
            provider.as_str(),
            profile.subject,
            profile.email
        )
        .execute(&mut *tx)
        .await?;

        let mut metadata = json!({ "via": via.as_str() });
        metadata[provider.email_metadata_key()] = json!(profile.email);
        SecurityEvent::new(provider.linked_event())
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(metadata)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;
        Ok(())
    }

    /// Where a round trip from the page of an account action returns, with
    /// its result under the provider's name.
    fn account_action_url(
        &self,
        action: AccountAction,
        provider: Provider,
        result: &str,
        reason: Option<&str>,
    ) -> String {
        let reason = reason
            .map(|reason| format!("&reason={reason}"))
            .unwrap_or_default();
        format!(
            "{}/account/{}?{}={result}{reason}",
            self.config.issuer,
            action.as_str(),
            provider.as_str(),
        )
    }

    /// Where a sign-in at the auth client returns, keeping the authorization
    /// request it is for.
    fn login_result_url(&self, result: &str, provider: Provider, request: Option<Uuid>) -> String {
        let request = request
            .map(|id| format!("&request={id}"))
            .unwrap_or_default();
        format!(
            "{}/?{LOGIN_RESULT_PARAM}={result}&provider={}{request}",
            self.config.issuer,
            provider.as_str(),
        )
    }

    /// A sign-in reports to the auth client's sign-in, an account action to
    /// its page.
    fn error_url(&self, page: &ResultPage, provider: Provider, reason: &str) -> String {
        match page {
            ResultPage::Login => format!(
                "{}/?{LOGIN_RESULT_PARAM}=error&provider={}&reason={reason}",
                self.config.issuer,
                provider.as_str(),
            ),
            ResultPage::AccountAction(action) => {
                self.account_action_url(*action, provider, "error", Some(reason))
            }
        }
    }

    /// Creates the account a new user of the provider confirmed after the
    /// callback. The provider has verified the email, so the account starts
    /// verified.
    pub async fn sign_up(
        &self,
        jar: CookieJar,
        pending: &OAuthPendingClaims,
        language: Locale,
        client: &ClientInfo,
    ) -> AppResult<LoginResult> {
        access::ensure_registration_open(&self.db).await?;

        let provider = pending.provider;
        let email = &pending.email;
        let mut tx = self.db.begin().await?;

        let user_id = sqlx::query_scalar!(
            r#"INSERT INTO accounts (email, password_hash, language, sign_up_preferences)
               VALUES ($1, NULL, $2, $3) RETURNING id"#,
            email,
            language.as_str(),
            json!({ "language": language }),
        )
        .fetch_one(&mut *tx)
        .await
        .map_err(account_exists_on_conflict)?;

        sqlx::query!(
            r#"INSERT INTO oauth_accounts (user_id, provider, provider_user_id, provider_email)
               VALUES ($1, $2, $3, $4)"#,
            user_id,
            provider.as_str(),
            pending.subject,
            email
        )
        .execute(&mut *tx)
        .await
        .map_err(account_exists_on_conflict)?;

        SecurityEvent::new(SecurityEventKind::AccountCreated)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "method": provider.sign_in_method().as_str() }))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        self.auth()
            .complete_sign_in(
                jar,
                user_id,
                email,
                false,
                provider.sign_in_method(),
                client,
            )
            .await
    }

    pub async fn unlink(
        &self,
        provider: Provider,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let methods = sign_in_methods::lock(&mut tx, user_id).await?;
        sign_in_methods::ensure_one_left_without(&methods, provider.sign_in_method())?;

        let unlinked = sqlx::query!(
            r#"DELETE FROM oauth_accounts WHERE user_id = $1 AND provider = $2"#,
            user_id,
            provider.as_str()
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if unlinked > 0 {
            SecurityEvent::new(provider.unlinked_event())
                .user(user_id)
                .actor(user_id)
                .client(client)
                .record(&mut *tx)
                .await?;
        }

        tx.commit().await?;

        if unlinked > 0 {
            security_notice::notify(
                &self.db,
                &self.state.email,
                user_id,
                provider.unlinked_notice(),
            );
        }

        Ok(())
    }

    pub async fn get_linked_providers(&self, user_id: Uuid) -> AppResult<Vec<LinkedProviderDto>> {
        let rows = sqlx::query!(
            r#"SELECT provider, provider_email FROM oauth_accounts WHERE user_id = $1"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(rows
            .into_iter()
            .map(|r| LinkedProviderDto {
                provider: r.provider,
                email: r.provider_email,
            })
            .collect())
    }

    /// The account the provider's identity signs in to, or `None` when no
    /// account has it or its email yet. An account that only shares the email
    /// gets the identity linked right away: the provider verified the
    /// address, and every account here proved its own with a code, at sign-up
    /// or when changing it, so both belong to the same person.
    async fn resolve_account(
        &self,
        provider: Provider,
        profile: &ProviderProfile,
        client: &ClientInfo,
    ) -> Result<Option<SignInAccount>, LinkError> {
        let linked = sqlx::query!(
            r#"SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2"#,
            provider.as_str(),
            profile.subject
        )
        .fetch_optional(&self.db)
        .await?;

        if let Some(row) = linked {
            let user = sqlx::query!(
                r#"SELECT id, email, mfa_enabled AND mfa_secret IS NOT NULL AS "mfa_required!"
                   FROM accounts WHERE id = $1"#,
                row.user_id
            )
            .fetch_one(&self.db)
            .await?;

            return Ok(Some(SignInAccount {
                user_id: user.id,
                email: user.email,
                mfa_required: user.mfa_required,
            }));
        }

        let Some(user) = sqlx::query!(
            r#"SELECT id, email, mfa_enabled AND mfa_secret IS NOT NULL AS "mfa_required!",
                      suspended
               FROM accounts WHERE email = $1"#,
            profile.email.to_lowercase()
        )
        .fetch_optional(&self.db)
        .await?
        else {
            return Ok(None);
        };

        // A suspended account gains no sign-in method; the sign-in itself is
        // refused once it reaches the ban check.
        if !user.suspended {
            self.link(provider, user.id, profile, LinkVia::SignIn, client)
                .await?;
            security_notice::notify(
                &self.db,
                &self.state.email,
                user.id,
                provider.linked_notice(),
            );
        }

        // Linking opens no way around the second factor: signing in with the
        // provider still demands it.
        Ok(Some(SignInAccount {
            user_id: user.id,
            email: user.email,
            mfa_required: user.mfa_required,
        }))
    }

    async fn exchange_code(&self, provider: Provider, code: &str) -> AppResult<String> {
        let redirect_uri = self.config.oauth_redirect_uri(provider);
        let client_id = self.client_id(provider)?;
        let client_secret = self.client_secret(provider)?;
        let params = [
            ("code", code),
            ("client_id", client_id),
            ("client_secret", client_secret.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
        ];

        let resp = self
            .http
            .post(provider.token_endpoint())
            .form(&params)
            .send()
            .await
            .map_err(|e| AppError::internal(format!("Token exchange failed: {e}")))?;

        if !resp.status().is_success() {
            return Err(AppError::internal(format!(
                "Token exchange answered {}",
                resp.status()
            )));
        }

        let tokens: TokenResponse = resp
            .json()
            .await
            .map_err(|_| AppError::internal("Failed to parse token response"))?;

        Ok(tokens.id_token)
    }

    /// Reads the ID token the token endpoint answered with. It came straight
    /// from the provider over TLS, so its signature needs no check (OpenID
    /// Connect Core 3.1.3.7); its claims still have to be for this client,
    /// this round trip and a verified address.
    fn verify_id_token(
        &self,
        provider: Provider,
        id_token: &str,
        expected_nonce: &str,
    ) -> AppResult<ProviderProfile> {
        let claims = decode_id_token_claims(id_token)?;

        if claims.aud != self.client_id(provider)? {
            return Err(AppError::Unauthorized("ID token audience mismatch.".into()));
        }
        if !provider.issued(&claims.iss) {
            return Err(AppError::Unauthorized("ID token issuer mismatch.".into()));
        }
        if claims.nonce.as_deref() != Some(expected_nonce) {
            return Err(AppError::Unauthorized("Nonce mismatch.".into()));
        }
        if claims.exp <= chrono::Utc::now().timestamp() {
            return Err(AppError::Unauthorized("ID token expired.".into()));
        }

        let holds = |claim: &Option<BoolClaim>| claim.as_ref().is_some_and(BoolClaim::is_true);
        let verified = holds(&claims.email_verified);
        let email_hidden = holds(&claims.is_private_email);
        match claims.email {
            Some(email) if !email.is_empty() && !claims.sub.is_empty() && verified => {
                Ok(ProviderProfile {
                    subject: claims.sub,
                    email,
                    email_hidden,
                })
            }
            _ => Err(AppError::Unauthorized(
                "ID token without subject or verified email.".into(),
            )),
        }
    }

    fn sign_oauth_cookie<T: serde::Serialize>(&self, claims: &T) -> AppResult<String> {
        jsonwebtoken::encode(
            &jsonwebtoken::Header::default(),
            claims,
            &jsonwebtoken::EncodingKey::from_secret(
                self.config.oauth_pending_jwt_secret.as_bytes(),
            ),
        )
        .map_err(|e| AppError::internal(e.to_string()))
    }

    fn sign_state_cookie(
        &self,
        state: &str,
        nonce: &str,
        provider: Provider,
        intent: OAuthIntent,
    ) -> AppResult<String> {
        let now = now_secs();

        self.sign_oauth_cookie(&OAuthStateClaims {
            state: state.to_string(),
            nonce: nonce.to_string(),
            provider,
            intent,
            purpose: "oauth_state".into(),
            iat: now,
            exp: now + STATE_COOKIE_TTL_SECS,
        })
    }

    fn sign_pending_cookie(
        &self,
        provider: Provider,
        profile: &ProviderProfile,
    ) -> AppResult<String> {
        let now = now_secs();

        self.sign_oauth_cookie(&OAuthPendingClaims {
            provider,
            subject: profile.subject.clone(),
            email: profile.email.to_lowercase(),
            email_hidden: profile.email_hidden,
            iat: now,
            exp: now + PENDING_COOKIE_TTL_SECS,
        })
    }

    fn verify_state_cookie(
        &self,
        cookie: Option<&str>,
        state_param: &str,
        provider: Provider,
    ) -> AppResult<OAuthStateClaims> {
        let token =
            cookie.ok_or_else(|| AppError::Unauthorized("OAuth state cookie missing.".into()))?;

        let data = jsonwebtoken::decode::<OAuthStateClaims>(
            token,
            &jsonwebtoken::DecodingKey::from_secret(
                self.config.oauth_pending_jwt_secret.as_bytes(),
            ),
            &hs256_validation(),
        )
        .map_err(|_| AppError::Unauthorized("Invalid OAuth state.".into()))?;

        let claims = data.claims;
        if claims.purpose != "oauth_state"
            || claims.state != state_param
            || claims.provider != provider
        {
            return Err(AppError::Unauthorized("OAuth state mismatch.".into()));
        }

        Ok(claims)
    }
}

/// Whether the provider's error says the user went back instead of
/// agreeing: Google answers `access_denied`, Apple `user_cancelled_authorize`.
fn is_cancellation(error: &str) -> bool {
    matches!(error, "access_denied" | "user_cancelled_authorize")
}

fn decode_id_token_claims(id_token: &str) -> AppResult<IdTokenClaims> {
    let payload = id_token
        .split('.')
        .nth(1)
        .filter(|_| id_token.split('.').count() == 3)
        .ok_or_else(|| AppError::Unauthorized("Malformed ID token.".into()))?;
    let payload =
        base64::Engine::decode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, payload)
            .map_err(|_| AppError::Unauthorized("Invalid token encoding.".into()))?;
    serde_json::from_slice(&payload)
        .map_err(|_| AppError::Unauthorized("Invalid token payload.".into()))
}

struct SignInAccount {
    user_id: Uuid,
    email: String,
    mfa_required: bool,
}

fn authentication_failed() -> AppError {
    AppError::Unauthorized("Authentication failed.".into())
}

fn decode_pending_claims(token: &str, secret: &[u8]) -> Option<OAuthPendingClaims> {
    jsonwebtoken::decode::<OAuthPendingClaims>(
        token,
        &jsonwebtoken::DecodingKey::from_secret(secret),
        &hs256_validation(),
    )
    .ok()
    .map(|data| data.claims)
}

/// An account for the email or the provider's identity appeared after the
/// callback, e.g. through a parallel email registration.
fn account_exists_on_conflict(err: sqlx::Error) -> AppError {
    match err.as_database_error() {
        Some(db) if db.is_unique_violation() => {
            AppError::bad_request("An account with this email address already exists.")
        }
        _ => AppError::Database(err),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;

    fn state_claims(intent: OAuthIntent) -> OAuthStateClaims {
        OAuthStateClaims {
            state: "state".into(),
            nonce: "nonce".into(),
            provider: Provider::Apple,
            intent,
            purpose: "oauth_state".into(),
            iat: 0,
            exp: 0,
        }
    }

    fn round_trip(intent: OAuthIntent) -> OAuthStateClaims {
        let json = serde_json::to_string(&state_claims(intent)).unwrap();
        serde_json::from_str::<OAuthStateClaims>(&json).unwrap()
    }

    #[test]
    fn account_action_intent_keeps_its_action_through_the_state_cookie() {
        let action_id = Uuid::new_v4();

        let decoded = round_trip(OAuthIntent::AccountAction {
            action_id,
            action: AccountAction::Apple,
            step: ProviderUse::Link,
        });
        assert_eq!(decoded.provider, Provider::Apple);
        assert!(matches!(
            decoded.intent,
            OAuthIntent::AccountAction {
                action_id: decoded,
                action: AccountAction::Apple,
                step: ProviderUse::Link,
            } if decoded == action_id
        ));
        assert!(matches!(
            round_trip(OAuthIntent::Login { request: None }).intent,
            OAuthIntent::Login { request: None }
        ));
    }

    #[tokio::test]
    async fn a_refused_sign_in_tells_the_login_page_why() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let reason = |error: AppError| {
            let (_, url) = service.login_failure(Provider::Google, &error);
            url.rsplit_once("reason=").unwrap().1.to_owned()
        };

        assert_eq!(
            reason(AuthFailure::AccountSuspended.into()),
            "account_suspended"
        );
        assert_eq!(reason(AppError::RegistrationPaused), "registration_paused");
        assert_eq!(reason(AppError::internal("x")), "server_error");
    }

    #[test]
    fn state_without_intent_or_provider_is_rejected() {
        let without_intent = r#"{"state":"s","nonce":"n","provider":"google","purpose":"oauth_state","iat":0,"exp":0}"#;
        let without_provider = r#"{"state":"s","nonce":"n","intent":"login","request":null,"purpose":"oauth_state","iat":0,"exp":0}"#;
        assert!(serde_json::from_str::<OAuthStateClaims>(without_intent).is_err());
        assert!(serde_json::from_str::<OAuthStateClaims>(without_provider).is_err());
    }

    #[tokio::test]
    async fn a_state_counts_only_at_the_provider_it_went_to() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let token = service
            .sign_state_cookie(
                "state",
                "nonce",
                Provider::Google,
                OAuthIntent::Login { request: None },
            )
            .unwrap();

        assert!(
            service
                .verify_state_cookie(Some(&token), "state", Provider::Google)
                .is_ok()
        );
        assert!(
            service
                .verify_state_cookie(Some(&token), "state", Provider::Apple)
                .is_err()
        );
        assert!(
            service
                .verify_state_cookie(Some(&token), "other", Provider::Google)
                .is_err()
        );
    }

    fn pending_token(secret: &[u8], provider: Provider) -> String {
        let now = now_secs();
        let claims = OAuthPendingClaims {
            provider,
            subject: "subject".into(),
            email: "user@example.com".into(),
            email_hidden: false,
            iat: now,
            exp: now + PENDING_COOKIE_TTL_SECS,
        };
        jsonwebtoken::encode(
            &jsonwebtoken::Header::default(),
            &claims,
            &jsonwebtoken::EncodingKey::from_secret(secret),
        )
        .unwrap()
    }

    #[test]
    fn pending_tokens_need_the_server_secret() {
        let secret = b"0123456789abcdef0123456789abcdef";
        let sign_up = pending_token(secret, Provider::Google);

        assert!(decode_pending_claims(&sign_up, secret).is_some());
        assert!(decode_pending_claims(&sign_up, b"another-secret").is_none());
    }

    #[tokio::test]
    async fn a_sign_up_finishes_only_with_the_provider_that_started_it() {
        let state = AppState::for_tests();
        let service = OAuthService::from_state(&state);
        let apple = pending_token(
            state.config.oauth_pending_jwt_secret.as_bytes(),
            Provider::Apple,
        );

        assert!(
            service
                .verify_pending_cookie(Some(&apple), Provider::Apple)
                .is_ok()
        );
        assert!(
            service
                .verify_pending_cookie(Some(&apple), Provider::Google)
                .is_err()
        );
    }

    #[test]
    fn a_pending_sign_up_shows_only_an_address_the_user_knows() {
        let shown = |email_hidden| {
            PendingProviderSignUpDto::from(OAuthPendingClaims {
                provider: Provider::Apple,
                subject: "subject".into(),
                email: "user@example.com".into(),
                email_hidden,
                iat: 0,
                exp: 0,
            })
            .email
        };

        assert_eq!(shown(false).as_deref(), Some("user@example.com"));
        assert_eq!(shown(true), None);
    }

    #[tokio::test]
    async fn results_name_the_provider_they_come_from() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let issuer = &service.config.issuer;

        assert_eq!(
            service.account_action_url(
                AccountAction::Passkey,
                Provider::Google,
                "second-factor",
                None
            ),
            format!("{issuer}/account/passkey?google=second-factor")
        );
        assert_eq!(
            service.error_url(
                &ResultPage::AccountAction(AccountAction::Apple),
                Provider::Apple,
                "account_taken"
            ),
            format!("{issuer}/account/apple?apple=error&reason=account_taken")
        );
        assert_eq!(
            service.error_url(&ResultPage::Login, Provider::Apple, "access_denied"),
            format!("{issuer}/?auth=error&provider=apple&reason=access_denied")
        );
        assert_eq!(
            service.login_result_url("signup-required", Provider::Google, None),
            format!("{issuer}/?auth=signup-required&provider=google")
        );
    }

    fn id_token(claims: serde_json::Value) -> String {
        let encode = |bytes: &[u8]| base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes);
        format!(
            "{}.{}.signature",
            encode(br#"{"alg":"RS256"}"#),
            encode(claims.to_string().as_bytes())
        )
    }

    #[test]
    fn apple_may_send_its_flags_as_text() {
        let claims = decode_id_token_claims(&id_token(json!({
            "iss": "https://appleid.apple.com",
            "aud": "com.olauda.signin",
            "sub": "001234.abcdef",
            "exp": 4_102_444_800_i64,
            "email": "abc@privaterelay.appleid.com",
            "email_verified": "true",
            "is_private_email": "true",
            "nonce": "nonce",
        })))
        .unwrap();

        assert!(claims.email_verified.unwrap().is_true());
        assert!(claims.is_private_email.unwrap().is_true());
        assert!(
            !decode_id_token_claims(&id_token(json!({
                "iss": "https://accounts.google.com",
                "aud": "client",
                "sub": "1",
                "exp": 0,
                "email_verified": false,
            })))
            .unwrap()
            .email_verified
            .unwrap()
            .is_true()
        );
        assert!(decode_id_token_claims("not-a-token").is_err());
    }

    #[test]
    fn going_back_at_either_provider_is_a_cancellation() {
        assert!(is_cancellation("access_denied"));
        assert!(is_cancellation("user_cancelled_authorize"));
        assert!(!is_cancellation("invalid_request"));
    }
}
