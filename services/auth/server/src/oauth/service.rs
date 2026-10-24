use super::{
    apple::{self, EndedLink},
    dto::AppleAnswerForm,
    id_token::{self, Expected, ProviderProfile},
    provider::IdentityProvider,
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
        encryption::EncryptedPayload,
        jwt::{hs256_validation, now_secs},
        locale::Locale,
    },
    config::{Config, OAUTH_PENDING_COOKIE, OAUTH_STATE_COOKIE},
    error::{AppError, AppResult},
    reauth::service::{ProviderReauth, ReauthService},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use axum_extra::extract::{CookieJar, cookie::Cookie, cookie::SameSite};
use cookie::time::Duration;
use serde::Deserialize;
use serde_json::json;
use sqlx::PgPool;
use std::sync::Arc;
use url::{Url, form_urlencoded};
use uuid::Uuid;

/// The cookie and the JWT inside it expire together.
const STATE_COOKIE_TTL_MINS: i64 = 10;
const PENDING_COOKIE_TTL_MINS: i64 = 15;
const STATE_COOKIE_TTL_SECS: u64 = STATE_COOKIE_TTL_MINS as u64 * 60;
const PENDING_COOKIE_TTL_SECS: u64 = PENDING_COOKIE_TTL_MINS as u64 * 60;

/// Query parameter under which the frontend reads the result of a sign-in.
const LOGIN_RESULT_PARAM: &str = "auth";

/// The reason a round trip comes back with when the user cancelled at the
/// provider.
const CANCELLED: &str = "access_denied";
/// What Apple calls a cancel.
const APPLE_CANCELLED: &str = "user_cancelled_authorize";

const ACCOUNT_TAKEN_CONSTRAINT: &str = "oauth_accounts_provider_provider_user_id_key";
const PROVIDER_ALREADY_LINKED_CONSTRAINT: &str = "oauth_accounts_user_id_provider_key";

/// Why the user went to the provider. It travels inside the signed state
/// cookie, so only the browser that started the round trip can complete it.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(tag = "intent", rename_all = "snake_case")]
pub enum OAuthIntent {
    /// Signs in at the auth client, or starts a sign-up when neither the
    /// provider's identity nor its email is known. `request` is the
    /// authorization request the sign-in is for.
    Login { request: Option<Uuid> },
    /// Confirms who the user is, or links the provider, on the page of an
    /// account action, which names the user and the session.
    AccountAction {
        action_id: Uuid,
        action: AccountAction,
        step: AccountActionStep,
    },
}

/// What the provider is asked for on the page of an account action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AccountActionStep {
    /// Confirms who the user is with the identity linked to them.
    Confirm,
    /// Links the identity as a way to sign in.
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
    /// So that no other provider's callback can complete the round trip.
    provider: IdentityProvider,
    #[serde(flatten)]
    intent: OAuthIntent,
    purpose: String,
    iat: u64,
    exp: u64,
}

#[derive(Deserialize)]
struct ProviderTokens {
    id_token: String,
    /// Only Apple's is kept, to revoke the link with.
    refresh_token: Option<String>,
}

/// What a provider answered a round trip with.
struct ProviderAnswer {
    profile: ProviderProfile,
    refresh_token: Option<String>,
}

/// How an identity came to be linked, as the security log records it.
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
    AccountTaken,
    ProviderAlreadyLinked,
    Failed(AppError),
}

impl LinkError {
    fn reason(&self, provider: IdentityProvider) -> &'static str {
        match self {
            Self::AccountTaken => provider.account_taken_reason(),
            Self::ProviderAlreadyLinked => "provider_already_linked",
            Self::Failed(_) => "server_error",
        }
    }
}

impl From<sqlx::Error> for LinkError {
    fn from(e: sqlx::Error) -> Self {
        match e.as_database_error().and_then(|db| db.constraint()) {
            Some(ACCOUNT_TAKEN_CONSTRAINT) => Self::AccountTaken,
            Some(PROVIDER_ALREADY_LINKED_CONSTRAINT) => Self::ProviderAlreadyLinked,
            _ => Self::Failed(AppError::Database(e)),
        }
    }
}

impl From<AppError> for LinkError {
    fn from(e: AppError) -> Self {
        Self::Failed(e)
    }
}

/// The identity the callback verified for a sign-up, until the user
/// accepted the terms.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct OAuthPendingClaims {
    pub provider: IdentityProvider,
    pub subject: String,
    pub email: String,
    /// Apple's refresh token for the link the sign-up creates.
    pub sealed_refresh_token: Option<EncryptedPayload>,
    pub iat: u64,
    pub exp: u64,
}

/// Where Apple's posted answer continues: the callback as a plain
/// navigation, which brings the state cookie along. A post from Apple's
/// origin carries none of this origin's cookies, since they are `SameSite=Lax`,
/// and changing that would weaken them for every request.
pub fn apple_callback_location(answer: &AppleAnswerForm) -> String {
    let mut query = form_urlencoded::Serializer::new(String::new());
    let pairs = [
        ("code", answer.code.as_deref()),
        ("state", answer.state.as_deref()),
        (
            "error",
            answer.error.as_deref().map(|error| match error {
                APPLE_CANCELLED => CANCELLED,
                other => other,
            }),
        ),
    ];
    for (key, value) in pairs {
        if let Some(value) = value {
            query.append_pair(key, value);
        }
    }

    format!("/auth/apple/callback?{}", query.finish())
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
        provider: IdentityProvider,
        intent: OAuthIntent,
    ) -> AppResult<(String, Cookie<'static>)> {
        let state_val = hex::encode(rand::random::<[u8; 32]>());
        let nonce = hex::encode(rand::random::<[u8; 32]>());

        let token = self.sign_state_cookie(provider, &state_val, &nonce, intent)?;

        let mut c = Cookie::new(OAUTH_STATE_COOKIE, token);
        c.set_http_only(true);
        c.set_secure(true);
        c.set_path("/");
        c.set_same_site(SameSite::Lax);
        c.set_max_age(Duration::minutes(STATE_COOKIE_TTL_MINS));

        let redirect = self.redirect_uri(provider);
        let params = [
            ("client_id", self.client_id(provider)?),
            ("redirect_uri", redirect.as_str()),
            ("response_type", "code"),
            ("state", &state_val),
            ("nonce", &nonce),
        ]
        .into_iter()
        .chain(provider.authorization_params().iter().copied());
        let url = Url::parse_with_params(provider.authorization_endpoint(), params)
            .map_err(|e| AppError::internal(e.to_string()))?;

        Ok((url.into(), c))
    }

    pub async fn handle_callback(
        &self,
        provider: IdentityProvider,
        jar: CookieJar,
        code: Option<&str>,
        state_param: Option<&str>,
        error_param: Option<&str>,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let state_cookie = jar.get(OAUTH_STATE_COOKIE).map(|c| c.value().to_owned());
        let state_cookie = state_cookie.as_deref();
        let empty_jar = CookieJar::new();

        let Some(state_param) = state_param else {
            return (
                empty_jar,
                self.error_url(provider, &ResultPage::Login, "invalid_request"),
            );
        };

        // The state is verified first so that every later result, including a
        // cancelled consent screen, reaches the page the flow started from.
        let state = match self.verify_state_cookie(provider, state_cookie, state_param) {
            Ok(s) => s,
            Err(_) => {
                return (
                    empty_jar,
                    self.error_url(provider, &ResultPage::Login, "invalid_state"),
                );
            }
        };

        let page = state.intent.result_page();

        if error_param == Some(CANCELLED) {
            return (empty_jar, self.error_url(provider, &page, CANCELLED));
        }

        let Some(code) = code else {
            return (
                empty_jar,
                self.error_url(provider, &page, "invalid_request"),
            );
        };

        let tokens = match self.exchange_code(provider, code).await {
            Ok(t) => t,
            Err(e) => {
                tracing::warn!(error = ?e, provider = provider.as_str(), "Code not exchanged");
                return (
                    empty_jar,
                    self.error_url(provider, &page, "token_exchange_failed"),
                );
            }
        };

        let expected = Expected {
            provider,
            audience: self.client_id(provider).unwrap_or_default(),
            nonce: &state.nonce,
            now: chrono::Utc::now().timestamp(),
        };
        let answer = match id_token::verify(&tokens.id_token, &expected) {
            Ok(profile) => ProviderAnswer {
                profile,
                refresh_token: tokens.refresh_token,
            },
            Err(_) => {
                return (empty_jar, self.error_url(provider, &page, "token_invalid"));
            }
        };

        match state.intent {
            OAuthIntent::Login { request } => {
                self.complete_login(provider, jar, request, &answer, client)
                    .await
            }
            OAuthIntent::AccountAction {
                action_id,
                action,
                step,
            } => {
                let result = self
                    .complete_account_action(provider, action_id, step, &answer, client)
                    .await;
                let url = match result {
                    Ok(result) => self.account_action_url(provider, action, result, None),
                    Err(reason) => {
                        self.error_url(provider, &ResultPage::AccountAction(action), reason)
                    }
                };
                (empty_jar, url)
            }
        }
    }

    /// The result of a round trip from the page of an account action, or
    /// the reason it has none.
    async fn complete_account_action(
        &self,
        provider: IdentityProvider,
        action_id: Uuid,
        step: AccountActionStep,
        answer: &ProviderAnswer,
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
            AccountActionStep::Confirm => {
                let confirmed = ReauthService::from_state(&self.state)
                    .with_provider(&active.user, provider, &answer.profile.subject, client)
                    .await;
                match confirmed {
                    Ok(ProviderReauth::Confirmed) => Ok("confirmed"),
                    Ok(ProviderReauth::SecondFactorPending) => {
                        match actions.await_second_factor(&active, provider).await {
                            Ok(()) => Ok("second-factor"),
                            Err(_) => Err("server_error"),
                        }
                    }
                    Err(AppError::Auth(_)) => Err(provider.account_mismatch_reason()),
                    Err(e) => {
                        tracing::error!(error = ?e, "Confirmation with a provider failed");
                        Err("server_error")
                    }
                }
            }
            AccountActionStep::Link => {
                // Checked again here: the confirmation may have lapsed while
                // the user was at the provider.
                let allowed = active
                    .require(provider.link_action())
                    .and_then(|()| active.require_recent_sign_in());
                if allowed.is_err() {
                    return Err("session_expired");
                }
                self.complete_link(provider, active.user.user_id, answer, client)
                    .await
            }
        }
    }

    async fn complete_login(
        &self,
        provider: IdentityProvider,
        jar: CookieJar,
        request: Option<Uuid>,
        answer: &ProviderAnswer,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let server_error = || {
            (
                CookieJar::new(),
                self.error_url(provider, &ResultPage::Login, "server_error"),
            )
        };

        let account = match self.resolve_account(provider, answer, client).await {
            Ok(Some(account)) => account,
            Ok(None) => {
                // Told now rather than after the sign-up form was filled in.
                if let Err(e) = access::ensure_registration_open(&self.db).await {
                    return self.login_failure(provider, &e);
                }
                return match self.sign_up_jar(jar, provider, answer).await {
                    Ok(jar) => (
                        jar,
                        self.login_result_url("signup-required", provider, request),
                    ),
                    Err(_) => server_error(),
                };
            }
            Err(e) => {
                if let LinkError::Failed(err) = &e {
                    tracing::error!(error = ?err, "Account of a provider identity not resolved");
                }
                return (
                    CookieJar::new(),
                    self.error_url(provider, &ResultPage::Login, e.reason(provider)),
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

    /// Paused sign-ups get their own reason, so the login page can say why
    /// instead of reporting a failure.
    fn login_failure(&self, provider: IdentityProvider, error: &AppError) -> (CookieJar, String) {
        let reason = match error {
            AppError::RegistrationPaused => "registration_paused",
            _ => "server_error",
        };
        (
            CookieJar::new(),
            self.error_url(provider, &ResultPage::Login, reason),
        )
    }

    async fn sign_up_jar(
        &self,
        jar: CookieJar,
        provider: IdentityProvider,
        answer: &ProviderAnswer,
    ) -> AppResult<CookieJar> {
        let pending_token = self.sign_pending_cookie(provider, answer).await?;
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

    /// The identity the callback verified for a sign-up, if the pending
    /// cookie has not expired.
    pub fn verify_pending_cookie(&self, token: Option<&str>) -> AppResult<OAuthPendingClaims> {
        token
            .and_then(|token| {
                decode_pending_claims(token, self.config.oauth_pending_jwt_secret.as_bytes())
            })
            .ok_or_else(|| AppError::Unauthorized("Authentication failed.".into()))
    }

    fn auth(&self) -> AuthService {
        AuthService::from_state(&self.state)
    }

    /// Links by the provider's subject, so its email may differ from the
    /// account email: the signed-in session already proves who the user is.
    async fn complete_link(
        &self,
        provider: IdentityProvider,
        user_id: Uuid,
        answer: &ProviderAnswer,
        client: &ClientInfo,
    ) -> Result<&'static str, &'static str> {
        let linked = self
            .link(provider, user_id, answer, LinkVia::Settings, client)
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
                if let LinkError::Failed(err) = &e {
                    tracing::error!(error = ?err, "Provider identity not linked");
                }
                Err(e.reason(provider))
            }
        }
    }

    async fn link(
        &self,
        provider: IdentityProvider,
        user_id: Uuid,
        answer: &ProviderAnswer,
        via: LinkVia,
        client: &ClientInfo,
    ) -> Result<(), LinkError> {
        let profile = &answer.profile;
        let sealed_refresh_token = self
            .sealed_refresh_token(provider, answer)
            .await?
            .map(|sealed| sealed.to_json());

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"INSERT INTO oauth_accounts
                   (user_id, provider, provider_user_id, provider_email, encrypted_refresh_token)
               VALUES ($1, $2, $3, $4, $5)"#,
            user_id,
            provider.as_str(),
            profile.subject,
            profile.email,
            sealed_refresh_token,
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(provider.linked_event())
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(link_metadata(provider, via, &profile.email))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;
        Ok(())
    }

    /// Apple's refresh token, sealed for the link about to be stored. Only
    /// Apple's links are revoked when they end.
    async fn sealed_refresh_token(
        &self,
        provider: IdentityProvider,
        answer: &ProviderAnswer,
    ) -> AppResult<Option<EncryptedPayload>> {
        match (provider, &answer.refresh_token) {
            (IdentityProvider::Apple, Some(token)) => {
                apple::seal_refresh_token(&self.state.encryption, &answer.profile.subject, token)
                    .await
                    .map(Some)
            }
            _ => Ok(None),
        }
    }

    /// Where a round trip from the page of an account action returns, with
    /// the result under the provider's name.
    fn account_action_url(
        &self,
        provider: IdentityProvider,
        action: AccountAction,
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
            provider.as_str()
        )
    }

    /// Where a sign-in at the auth client returns, keeping the authorization
    /// request it is for.
    fn login_result_url(
        &self,
        result: &str,
        provider: IdentityProvider,
        request: Option<Uuid>,
    ) -> String {
        let request = request
            .map(|id| format!("&request={id}"))
            .unwrap_or_default();
        format!(
            "{}/?{LOGIN_RESULT_PARAM}={result}&provider={}{request}",
            self.config.issuer,
            provider.as_str()
        )
    }

    /// A sign-in reports to the auth client's sign-in, an account action to
    /// its page.
    fn error_url(&self, provider: IdentityProvider, page: &ResultPage, reason: &str) -> String {
        match page {
            ResultPage::Login => format!(
                "{}/?{LOGIN_RESULT_PARAM}=error&provider={}&reason={reason}",
                self.config.issuer,
                provider.as_str()
            ),
            ResultPage::AccountAction(action) => {
                self.account_action_url(provider, *action, "error", Some(reason))
            }
        }
    }

    /// Creates the account a new user of the provider confirmed after the
    /// callback. The provider has verified the email, so the account starts
    /// verified.
    pub async fn sign_up_with_provider(
        &self,
        jar: CookieJar,
        pending: &OAuthPendingClaims,
        language: Locale,
        client: &ClientInfo,
    ) -> AppResult<LoginResult> {
        access::ensure_registration_open(&self.db).await?;

        let email = &pending.email;
        let method = pending.provider.sign_in_method();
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
            r#"INSERT INTO oauth_accounts
                   (user_id, provider, provider_user_id, provider_email, encrypted_refresh_token)
               VALUES ($1, $2, $3, $4, $5)"#,
            user_id,
            pending.provider.as_str(),
            pending.subject,
            email,
            pending
                .sealed_refresh_token
                .as_ref()
                .map(EncryptedPayload::to_json),
        )
        .execute(&mut *tx)
        .await
        .map_err(account_exists_on_conflict)?;

        SecurityEvent::new(SecurityEventKind::AccountCreated)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "method": method.as_str() }))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        self.auth()
            .complete_sign_in(jar, user_id, email, false, method, client)
            .await
    }

    pub async fn unlink(
        &self,
        provider: IdentityProvider,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let methods = sign_in_methods::lock(&mut tx, user_id).await?;
        sign_in_methods::ensure_one_left_without(&methods, provider.sign_in_method())?;

        let unlinked = sqlx::query!(
            r#"DELETE FROM oauth_accounts WHERE user_id = $1 AND provider = $2
               RETURNING provider_user_id, encrypted_refresh_token"#,
            user_id,
            provider.as_str()
        )
        .fetch_optional(&mut *tx)
        .await?;

        if unlinked.is_some() {
            SecurityEvent::new(provider.unlinked_event())
                .user(user_id)
                .actor(user_id)
                .client(client)
                .record(&mut *tx)
                .await?;
        }

        tx.commit().await?;

        let Some(unlinked) = unlinked else {
            return Ok(());
        };
        security_notice::notify(
            &self.db,
            &self.state.email,
            user_id,
            provider.unlinked_notice(),
        );
        if provider == IdentityProvider::Apple {
            apple::Revoker::from_state(&self.state).revoke_in_background(EndedLink::new(
                unlinked.provider_user_id,
                unlinked.encrypted_refresh_token,
            ));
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
    /// address, and every account here proved it at sign-up and cannot change
    /// it, so both belong to the same person.
    async fn resolve_account(
        &self,
        provider: IdentityProvider,
        answer: &ProviderAnswer,
        client: &ClientInfo,
    ) -> Result<Option<SignInAccount>, LinkError> {
        let profile = &answer.profile;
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
            r#"SELECT id, email, mfa_enabled AND mfa_secret IS NOT NULL AS "mfa_required!"
               FROM accounts WHERE email = $1"#,
            profile.email.to_lowercase()
        )
        .fetch_optional(&self.db)
        .await?
        else {
            return Ok(None);
        };

        self.link(provider, user.id, answer, LinkVia::SignIn, client)
            .await?;
        security_notice::notify(
            &self.db,
            &self.state.email,
            user.id,
            provider.linked_notice(),
        );

        // Linking opens no way around the second factor: signing in with the
        // provider still demands it.
        Ok(Some(SignInAccount {
            user_id: user.id,
            email: user.email,
            mfa_required: user.mfa_required,
        }))
    }

    async fn exchange_code(
        &self,
        provider: IdentityProvider,
        code: &str,
    ) -> AppResult<ProviderTokens> {
        let redirect_uri = self.redirect_uri(provider);
        let client_secret = self.client_secret(provider)?;
        let params = [
            ("code", code),
            ("client_id", self.client_id(provider)?),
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
                "{} refused the code with {}",
                provider.name(),
                resp.status()
            )));
        }

        resp.json()
            .await
            .map_err(|_| AppError::internal("Failed to parse token response"))
    }

    /// Where the provider sends the browser back to.
    fn redirect_uri(&self, provider: IdentityProvider) -> String {
        format!("{}/auth/{}/callback", self.config.issuer, provider.as_str())
    }

    fn client_id(&self, provider: IdentityProvider) -> AppResult<&str> {
        match provider {
            IdentityProvider::Google => self.config.google_client_id.as_deref(),
            IdentityProvider::Apple => self
                .config
                .apple
                .as_ref()
                .map(|apple| apple.client_id.as_str()),
        }
        .ok_or_else(|| not_set_up(provider))
    }

    fn client_secret(&self, provider: IdentityProvider) -> AppResult<String> {
        match provider {
            IdentityProvider::Google => self
                .config
                .google_client_secret
                .clone()
                .ok_or_else(|| not_set_up(provider)),
            IdentityProvider::Apple => apple::client_secret(
                self.config
                    .apple
                    .as_ref()
                    .ok_or_else(|| not_set_up(provider))?,
            ),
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
        provider: IdentityProvider,
        state: &str,
        nonce: &str,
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

    async fn sign_pending_cookie(
        &self,
        provider: IdentityProvider,
        answer: &ProviderAnswer,
    ) -> AppResult<String> {
        let now = now_secs();

        self.sign_oauth_cookie(&OAuthPendingClaims {
            provider,
            subject: answer.profile.subject.clone(),
            email: answer.profile.email.to_lowercase(),
            sealed_refresh_token: self.sealed_refresh_token(provider, answer).await?,
            iat: now,
            exp: now + PENDING_COOKIE_TTL_SECS,
        })
    }

    fn verify_state_cookie(
        &self,
        provider: IdentityProvider,
        cookie: Option<&str>,
        state_param: &str,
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

struct SignInAccount {
    user_id: Uuid,
    email: String,
    mfa_required: bool,
}

fn not_set_up(provider: IdentityProvider) -> AppError {
    AppError::internal(format!("Signing in with {} is not set up", provider.name()))
}

/// The security log's details of a new link. Google's address has been
/// logged as `googleEmail`, so each provider's keeps its own name.
fn link_metadata(provider: IdentityProvider, via: LinkVia, email: &str) -> serde_json::Value {
    let mut metadata = json!({ "via": via.as_str() });
    metadata[format!("{}Email", provider.as_str())] = json!(email);
    metadata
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

    fn state_claims(intent: OAuthIntent) -> OAuthStateClaims {
        OAuthStateClaims {
            state: "state".into(),
            nonce: "nonce".into(),
            provider: IdentityProvider::Apple,
            intent,
            purpose: "oauth_state".into(),
            iat: 0,
            exp: 0,
        }
    }

    fn round_trip(intent: OAuthIntent) -> OAuthIntent {
        let json = serde_json::to_string(&state_claims(intent)).unwrap();
        serde_json::from_str::<OAuthStateClaims>(&json)
            .unwrap()
            .intent
    }

    #[test]
    fn account_action_intent_keeps_its_action_through_the_state_cookie() {
        let action_id = Uuid::new_v4();

        assert!(matches!(
            round_trip(OAuthIntent::AccountAction {
                action_id,
                action: AccountAction::Apple,
                step: AccountActionStep::Link,
            }),
            OAuthIntent::AccountAction {
                action_id: decoded,
                action: AccountAction::Apple,
                step: AccountActionStep::Link,
            } if decoded == action_id
        ));
        assert!(matches!(
            round_trip(OAuthIntent::Login { request: None }),
            OAuthIntent::Login { request: None }
        ));
    }

    #[test]
    fn state_without_intent_is_rejected() {
        let json = r#"{"state":"s","nonce":"n","provider":"google","purpose":"oauth_state","iat":0,"exp":0}"#;
        assert!(serde_json::from_str::<OAuthStateClaims>(json).is_err());
    }

    #[tokio::test]
    async fn a_round_trip_completes_only_at_its_own_providers_callback() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let token = service
            .sign_state_cookie(
                IdentityProvider::Google,
                "state",
                "nonce",
                OAuthIntent::Login { request: None },
            )
            .unwrap();

        assert!(
            service
                .verify_state_cookie(IdentityProvider::Google, Some(&token), "state")
                .is_ok()
        );
        assert!(
            service
                .verify_state_cookie(IdentityProvider::Apple, Some(&token), "state")
                .is_err()
        );
        assert!(
            service
                .verify_state_cookie(IdentityProvider::Google, Some(&token), "other")
                .is_err()
        );
    }

    fn pending_token(secret: &[u8]) -> String {
        let now = now_secs();
        let claims = OAuthPendingClaims {
            provider: IdentityProvider::Google,
            subject: "google-subject".into(),
            email: "user@example.com".into(),
            sealed_refresh_token: None,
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
        let sign_up = pending_token(secret);

        assert!(decode_pending_claims(&sign_up, secret).is_some());
        assert!(decode_pending_claims(&sign_up, b"another-secret").is_none());
    }

    #[tokio::test]
    async fn results_return_under_the_providers_name() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let issuer = &service.config.issuer;

        assert_eq!(
            service.account_action_url(
                IdentityProvider::Google,
                AccountAction::Passkey,
                "second-factor",
                None
            ),
            format!("{issuer}/account/passkey?google=second-factor")
        );
        assert_eq!(
            service.error_url(
                IdentityProvider::Apple,
                &ResultPage::AccountAction(AccountAction::Apple),
                "apple_account_taken"
            ),
            format!("{issuer}/account/apple?apple=error&reason=apple_account_taken")
        );
        assert_eq!(
            service.error_url(IdentityProvider::Google, &ResultPage::Login, CANCELLED),
            format!("{issuer}/?auth=error&provider=google&reason=access_denied")
        );
        let request = Uuid::nil();
        assert_eq!(
            service.login_result_url("signup-required", IdentityProvider::Apple, Some(request)),
            format!("{issuer}/?auth=signup-required&provider=apple&request={request}")
        );
    }

    #[test]
    fn apples_answer_continues_at_the_callback() {
        let answer = AppleAnswerForm {
            code: Some("c0de".into()),
            state: Some("a b&c".into()),
            error: None,
        };
        assert_eq!(
            apple_callback_location(&answer),
            "/auth/apple/callback?code=c0de&state=a+b%26c"
        );

        let cancelled = AppleAnswerForm {
            code: None,
            state: Some("state".into()),
            error: Some(APPLE_CANCELLED.into()),
        };
        assert_eq!(
            apple_callback_location(&cancelled),
            "/auth/apple/callback?state=state&error=access_denied"
        );
    }

    #[test]
    fn a_link_logs_the_address_under_its_providers_name() {
        assert_eq!(
            link_metadata(IdentityProvider::Google, LinkVia::Settings, "a@example.com"),
            json!({ "via": "settings", "googleEmail": "a@example.com" })
        );
        assert_eq!(
            link_metadata(IdentityProvider::Apple, LinkVia::SignIn, "b@example.com"),
            json!({ "via": "sign_in", "appleEmail": "b@example.com" })
        );
    }
}
