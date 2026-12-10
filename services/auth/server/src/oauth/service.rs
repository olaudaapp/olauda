use crate::{
    account_actions::{dto::AccountAction, service::AccountActionService},
    auth::{
        access, security_notice,
        service::{AuthService, LoginResult},
        sign_in_methods::{self, SignInMethod},
    },
    common::{
        account::LinkedProviderDto,
        client::ClientInfo,
        email::SecurityNotice,
        jwt::{hs256_validation, now_secs},
        locale::Locale,
    },
    config::{Config, OAUTH_PENDING_COOKIE, OAUTH_STATE_COOKIE},
    error::{AppError, AppResult},
    reauth::service::{GoogleReauth, ReauthService},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use axum_extra::extract::{CookieJar, cookie::Cookie, cookie::SameSite};
use cookie::time::Duration;
use serde_json::{Value, json};
use sqlx::PgPool;
use std::sync::Arc;
use uuid::Uuid;

/// The cookie and the JWT inside it expire together.
const STATE_COOKIE_TTL_MINS: i64 = 10;
const PENDING_COOKIE_TTL_MINS: i64 = 15;
const STATE_COOKIE_TTL_SECS: u64 = STATE_COOKIE_TTL_MINS as u64 * 60;
const PENDING_COOKIE_TTL_SECS: u64 = PENDING_COOKIE_TTL_MINS as u64 * 60;

/// Query parameter under which the frontend reads the result of a sign-in.
const LOGIN_RESULT_PARAM: &str = "auth";
/// Query parameter under which the page of an account action reads the
/// result of a confirmation or a link.
const ACCOUNT_ACTION_RESULT_PARAM: &str = "google";

const GOOGLE_ACCOUNT_TAKEN_CONSTRAINT: &str = "oauth_accounts_provider_provider_user_id_key";
const PROVIDER_ALREADY_LINKED_CONSTRAINT: &str = "oauth_accounts_user_id_provider_key";

/// Why the user went to Google. It travels inside the signed state cookie, so
/// only the browser that started the round trip can complete it.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(tag = "intent", rename_all = "snake_case")]
pub enum OAuthIntent {
    /// Signs in at the auth client, or starts a sign-up when neither the Google
    /// account nor its email is known. `request` is the authorization request
    /// the sign-in is for.
    Login { request: Option<Uuid> },
    /// Confirms who the user is, or links Google, on the page of an account
    /// action, which names the user and the session.
    AccountAction {
        action_id: Uuid,
        action: AccountAction,
        google: GoogleUse,
    },
}

/// What Google is asked for on the page of an account action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GoogleUse {
    /// Confirms who the user is with the Google account linked to them.
    Confirm,
    /// Links the Google account as a way to sign in.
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
    #[serde(flatten)]
    intent: OAuthIntent,
    purpose: String,
    iat: u64,
    exp: u64,
}

struct GoogleProfile {
    subject: String,
    email: String,
}

/// How a Google identity came to be linked, as the security log records it.
#[derive(Debug, Clone, Copy)]
enum GoogleLinkVia {
    /// The user linked it in their account settings.
    Settings,
    /// A Google sign-in matched the account's email and linked it.
    SignIn,
}

impl GoogleLinkVia {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Settings => "settings",
            Self::SignIn => "sign_in",
        }
    }
}

enum LinkError {
    GoogleAccountTaken,
    ProviderAlreadyLinked,
    Database(sqlx::Error),
}

impl LinkError {
    fn reason(&self) -> &'static str {
        match self {
            Self::GoogleAccountTaken => "google_account_taken",
            Self::ProviderAlreadyLinked => "provider_already_linked",
            Self::Database(_) => "server_error",
        }
    }
}

impl From<sqlx::Error> for LinkError {
    fn from(e: sqlx::Error) -> Self {
        match e.as_database_error().and_then(|db| db.constraint()) {
            Some(GOOGLE_ACCOUNT_TAKEN_CONSTRAINT) => Self::GoogleAccountTaken,
            Some(PROVIDER_ALREADY_LINKED_CONSTRAINT) => Self::ProviderAlreadyLinked,
            _ => Self::Database(e),
        }
    }
}

impl From<LinkError> for AppError {
    fn from(e: LinkError) -> Self {
        match e {
            LinkError::GoogleAccountTaken => {
                AppError::bad_request("This Google account is already linked to an account.")
            }
            LinkError::ProviderAlreadyLinked => {
                AppError::bad_request("This account is already linked to a Google account.")
            }
            LinkError::Database(e) => AppError::Database(e),
        }
    }
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct OAuthPendingClaims {
    pub google_id: String,
    pub google_email: String,
    pub iat: u64,
    pub exp: u64,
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
    pub fn build_google_auth_url(
        &self,
        intent: OAuthIntent,
    ) -> AppResult<(String, Cookie<'static>)> {
        let state_bytes: [u8; 32] = rand::random();

        let state_val = hex::encode(state_bytes);

        let nonce_bytes: [u8; 32] = rand::random();

        let nonce = hex::encode(nonce_bytes);

        let (client_id, _) = self.google_credentials()?;

        let token = self.sign_state_cookie(&state_val, &nonce, intent)?;
        let c = self.state_cookie(token, Duration::minutes(STATE_COOKIE_TTL_MINS));

        let redirect = self.config.google_redirect_uri();

        let params = [
            ("client_id", client_id),
            ("redirect_uri", redirect.as_str()),
            ("response_type", "code"),
            ("scope", "openid email"),
            ("state", &state_val),
            ("nonce", &nonce),
            ("access_type", "online"),
            ("prompt", "select_account"),
        ];
        let url = format!(
            "https://accounts.google.com/o/oauth2/v2/auth?{}",
            params
                .iter()
                .map(|(k, v)| format!("{k}={}", urlencoding::encode(v)))
                .collect::<Vec<_>>()
                .join("&")
        );

        Ok((url, c))
    }

    /// The client ID and secret of the Google sign-in, which a deployment
    /// without it lacks.
    fn google_credentials(&self) -> AppResult<(&str, &str)> {
        match (
            self.config.google_client_id.as_deref(),
            self.config.google_client_secret.as_deref(),
        ) {
            (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty() => Ok((id, secret)),
            _ => Err(AppError::internal("Google sign-in is not configured")),
        }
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
        jar: CookieJar,
        code: Option<&str>,
        state_param: Option<&str>,
        error_param: Option<&str>,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let (jar, url) = self
            .finish_round_trip(jar, code, state_param, error_param, client)
            .await;
        (
            jar.add(self.state_cookie(String::new(), Duration::ZERO)),
            url,
        )
    }

    async fn finish_round_trip(
        &self,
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
                self.error_url(&ResultPage::Login, "invalid_request"),
            );
        };

        // The state is verified first so that every later result, including a
        // cancelled consent screen, reaches the page the flow started from.
        let state = match self.verify_state_cookie(state_cookie, state_param) {
            Ok(s) => s,
            Err(_) => {
                return (
                    empty_jar,
                    self.error_url(&ResultPage::Login, "invalid_state"),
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
            return (empty_jar, self.error_url(&page, "network_blocked"));
        }

        if error_param == Some("access_denied") {
            return (empty_jar, self.error_url(&page, "access_denied"));
        }

        let Some(code) = code else {
            return (empty_jar, self.error_url(&page, "invalid_request"));
        };

        let id_token = match self.exchange_code(code).await {
            Ok(t) => t,
            Err(_) => {
                return (empty_jar, self.error_url(&page, "token_exchange_failed"));
            }
        };

        let profile = match self.verify_id_token(&id_token, &state.nonce).await {
            Ok(p) => p,
            Err(_) => return (empty_jar, self.error_url(&page, "token_invalid")),
        };

        match state.intent {
            OAuthIntent::Login { request } => {
                self.complete_login(jar, request, &profile, client).await
            }
            OAuthIntent::AccountAction {
                action_id,
                action,
                google,
            } => {
                let result = self
                    .complete_account_action(action_id, google, &profile, client)
                    .await;
                let page = ResultPage::AccountAction(action);
                let url = match result {
                    Ok(result) => self.account_action_url(action, result, None),
                    Err(reason) => self.error_url(&page, reason),
                };
                (empty_jar, url)
            }
        }
    }

    /// The result of a round trip from the page of an account action, or
    /// the reason it has none.
    async fn complete_account_action(
        &self,
        action_id: Uuid,
        google: GoogleUse,
        profile: &GoogleProfile,
        client: &ClientInfo,
    ) -> Result<&'static str, &'static str> {
        let actions = AccountActionService::from_state(&self.state);
        let active = match actions.by_id(action_id).await {
            Ok(active) => active,
            Err(AppError::AccountActionExpired) => return Err("session_expired"),
            Err(e) => {
                tracing::error!(error = ?e, "Account action of a Google round trip unreadable");
                return Err("server_error");
            }
        };

        match google {
            GoogleUse::Confirm => {
                let confirmed = ReauthService::from_state(&self.state)
                    .with_google(&active.user, &profile.subject, client)
                    .await;
                match confirmed {
                    Ok(GoogleReauth::Confirmed) => Ok("confirmed"),
                    Ok(GoogleReauth::SecondFactorPending) => {
                        match actions.await_second_factor(&active).await {
                            Ok(()) => Ok("second-factor"),
                            Err(_) => Err("server_error"),
                        }
                    }
                    Err(AppError::Auth(_)) => Err("google_account_mismatch"),
                    Err(e) => {
                        tracing::error!(error = ?e, "Google confirmation failed");
                        Err("server_error")
                    }
                }
            }
            GoogleUse::Link => {
                // Checked again here: the confirmation may have lapsed while
                // the user was at Google.
                let allowed = active
                    .require(AccountAction::Google)
                    .and_then(|()| active.require_recent_sign_in());
                if allowed.is_err() {
                    return Err("session_expired");
                }
                self.complete_link(active.user.user_id, profile, client)
                    .await
            }
        }
    }

    async fn complete_login(
        &self,
        jar: CookieJar,
        request: Option<Uuid>,
        profile: &GoogleProfile,
        client: &ClientInfo,
    ) -> (CookieJar, String) {
        let server_error = || {
            (
                CookieJar::new(),
                self.error_url(&ResultPage::Login, "server_error"),
            )
        };

        let account = match self.resolve_account(profile, client).await {
            Ok(Some(account)) => account,
            Ok(None) => {
                // Told now rather than after the sign-up form was filled in.
                if let Err(e) = access::ensure_registration_open(&self.db).await {
                    return self.login_failure(&e);
                }
                return match self.sign_up_jar(jar, profile) {
                    Ok(jar) => (jar, self.login_result_url("signup-required", request)),
                    Err(_) => server_error(),
                };
            }
            Err(e) => {
                if let LinkError::Database(db_err) = &e {
                    tracing::error!(error = %db_err, "failed to resolve google account");
                }
                return (
                    CookieJar::new(),
                    self.error_url(&ResultPage::Login, e.reason()),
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
                SignInMethod::Google,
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
                None => (jar, self.login_result_url("success", None)),
            },
            Ok(LoginResult::MfaRequired(jar)) => {
                (jar, self.login_result_url("mfa-pending", request))
            }
            Err(e) => self.login_failure(&e),
        }
    }

    /// Paused sign-ups get their own reason, so the login page can say why
    /// instead of reporting a failure.
    fn login_failure(&self, error: &AppError) -> (CookieJar, String) {
        let reason = match error {
            AppError::RegistrationPaused => "registration_paused",
            _ => "server_error",
        };
        (CookieJar::new(), self.error_url(&ResultPage::Login, reason))
    }

    fn sign_up_jar(&self, jar: CookieJar, profile: &GoogleProfile) -> AppResult<CookieJar> {
        let pending_token = self.sign_pending_cookie(profile)?;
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

    /// The Google identity the callback verified for a sign-up, if the
    /// pending cookie has not expired.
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

    /// Links by Google subject, so the Google email may differ from the
    /// account email: the signed-in session already proves who the user is.
    async fn complete_link(
        &self,
        user_id: Uuid,
        profile: &GoogleProfile,
        client: &ClientInfo,
    ) -> Result<&'static str, &'static str> {
        let linked = self
            .link_google(user_id, profile, GoogleLinkVia::Settings, client)
            .await;

        match linked {
            Ok(()) => {
                security_notice::notify(
                    &self.db,
                    &self.state.email,
                    user_id,
                    SecurityNotice::GoogleLinked,
                );
                Ok("linked")
            }
            Err(e) => {
                if let LinkError::Database(db_err) = &e {
                    tracing::error!(error = %db_err, "failed to link google account");
                }
                Err(e.reason())
            }
        }
    }

    async fn link_google(
        &self,
        user_id: Uuid,
        profile: &GoogleProfile,
        via: GoogleLinkVia,
        client: &ClientInfo,
    ) -> Result<(), LinkError> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"INSERT INTO oauth_accounts (user_id, provider, provider_user_id, provider_email)
               VALUES ($1, 'google', $2, $3)"#,
            user_id,
            profile.subject,
            profile.email
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::GoogleLinked)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "via": via.as_str(), "googleEmail": profile.email }))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;
        Ok(())
    }

    /// Where a round trip from the page of an account action returns.
    fn account_action_url(
        &self,
        action: AccountAction,
        result: &str,
        reason: Option<&str>,
    ) -> String {
        let reason = reason
            .map(|reason| format!("&reason={reason}"))
            .unwrap_or_default();
        format!(
            "{}/account/{}?{ACCOUNT_ACTION_RESULT_PARAM}={result}{reason}",
            self.config.issuer,
            action.as_str()
        )
    }

    /// Where a sign-in at the auth client returns, keeping the authorization
    /// request it is for.
    fn login_result_url(&self, result: &str, request: Option<Uuid>) -> String {
        let request = request
            .map(|id| format!("&request={id}"))
            .unwrap_or_default();
        format!(
            "{}/?{LOGIN_RESULT_PARAM}={result}{request}",
            self.config.issuer
        )
    }

    /// A sign-in reports to the auth client's sign-in, an account action to
    /// its page.
    fn error_url(&self, page: &ResultPage, reason: &str) -> String {
        match page {
            ResultPage::Login => format!(
                "{}/?{LOGIN_RESULT_PARAM}=error&reason={reason}",
                self.config.issuer
            ),
            ResultPage::AccountAction(action) => {
                self.account_action_url(*action, "error", Some(reason))
            }
        }
    }

    /// Creates the account a new Google user confirmed after the callback.
    /// Google has verified the email, so the account starts verified.
    pub async fn sign_up_with_google(
        &self,
        jar: CookieJar,
        pending: &OAuthPendingClaims,
        language: Locale,
        client: &ClientInfo,
    ) -> AppResult<LoginResult> {
        access::ensure_registration_open(&self.db).await?;

        let email = &pending.google_email;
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
               VALUES ($1, 'google', $2, $3)"#,
            user_id,
            pending.google_id,
            email
        )
        .execute(&mut *tx)
        .await
        .map_err(account_exists_on_conflict)?;

        SecurityEvent::new(SecurityEventKind::AccountCreated)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "method": SignInMethod::Google.as_str() }))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        self.auth()
            .complete_sign_in(jar, user_id, email, false, SignInMethod::Google, client)
            .await
    }

    pub async fn unlink_google_account(&self, user_id: Uuid, client: &ClientInfo) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let methods = sign_in_methods::lock(&mut tx, user_id).await?;
        sign_in_methods::ensure_one_left_without(&methods, SignInMethod::Google)?;

        let unlinked = sqlx::query!(
            r#"DELETE FROM oauth_accounts WHERE user_id = $1 AND provider = 'google'"#,
            user_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if unlinked > 0 {
            SecurityEvent::new(SecurityEventKind::GoogleUnlinked)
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
                SecurityNotice::GoogleUnlinked,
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

    /// The account the Google identity signs in to, or `None` when no account
    /// has it or its email yet. An account that only shares the email gets the
    /// Google identity linked right away: Google verified the address, and
    /// every account here proved it at sign-up and cannot change it, so both
    /// belong to the same person.
    async fn resolve_account(
        &self,
        profile: &GoogleProfile,
        client: &ClientInfo,
    ) -> Result<Option<SignInAccount>, LinkError> {
        let linked = sqlx::query!(
            r#"SELECT user_id FROM oauth_accounts WHERE provider = 'google' AND provider_user_id = $1"#,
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
            self.link_google(user.id, profile, GoogleLinkVia::SignIn, client)
                .await?;
            security_notice::notify(
                &self.db,
                &self.state.email,
                user.id,
                SecurityNotice::GoogleLinked,
            );
        }

        // Linking opens no way around the second factor: signing in with
        // Google still demands it.
        Ok(Some(SignInAccount {
            user_id: user.id,
            email: user.email,
            mfa_required: user.mfa_required,
        }))
    }

    async fn exchange_code(&self, code: &str) -> AppResult<String> {
        let redirect_uri = self.config.google_redirect_uri();
        let (client_id, client_secret) = self.google_credentials()?;
        let params = [
            ("code", code),
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
        ];

        let resp = self
            .http
            .post("https://oauth2.googleapis.com/token")
            .form(&params)
            .send()
            .await
            .map_err(|e| AppError::internal(format!("Token exchange failed: {e}")))?;

        if !resp.status().is_success() {
            return Err(AppError::internal("Google token exchange failed"));
        }

        let data: Value = resp
            .json()
            .await
            .map_err(|_| AppError::internal("Failed to parse token response"))?;

        Ok(data["id_token"].as_str().unwrap_or("").to_string())
    }

    async fn verify_id_token(
        &self,
        id_token: &str,
        expected_nonce: &str,
    ) -> AppResult<GoogleProfile> {
        let parts: Vec<&str> = id_token.split('.').collect();

        if parts.len() != 3 {
            return Err(AppError::Unauthorized("Malformed ID token.".into()));
        }

        let payload =
            base64::Engine::decode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, parts[1])
                .map_err(|_| AppError::Unauthorized("Invalid token encoding.".into()))?;

        let claims: Value = serde_json::from_slice(&payload)
            .map_err(|_| AppError::Unauthorized("Invalid token payload.".into()))?;

        let sub = claims["sub"].as_str().unwrap_or("").to_string();

        let email = claims["email"].as_str().unwrap_or("").to_string();

        if sub.is_empty() || email.is_empty() {
            return Err(AppError::Unauthorized(
                "ID token missing subject or email.".into(),
            ));
        }

        let nonce = claims["nonce"].as_str().unwrap_or("");

        let email_verified = claims["email_verified"].as_bool().unwrap_or(false);

        let aud = claims["aud"].as_str().unwrap_or("");
        let (expected_aud, _) = self.google_credentials()?;
        if aud != expected_aud {
            return Err(AppError::Unauthorized("ID token audience mismatch.".into()));
        }

        let iss = claims["iss"].as_str().unwrap_or("");
        if iss != "accounts.google.com" && iss != "https://accounts.google.com" {
            return Err(AppError::Unauthorized("ID token issuer mismatch.".into()));
        }

        if !email_verified {
            return Err(AppError::Unauthorized("Google email not verified.".into()));
        }
        if nonce != expected_nonce {
            return Err(AppError::Unauthorized("Nonce mismatch.".into()));
        }

        let exp = claims["exp"].as_i64().unwrap_or(0);

        if exp <= chrono::Utc::now().timestamp() {
            return Err(AppError::Unauthorized("ID token expired.".into()));
        }

        Ok(GoogleProfile {
            subject: sub,
            email,
        })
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
        intent: OAuthIntent,
    ) -> AppResult<String> {
        let now = now_secs();

        self.sign_oauth_cookie(&OAuthStateClaims {
            state: state.to_string(),
            nonce: nonce.to_string(),
            intent,
            purpose: "oauth_state".into(),
            iat: now,
            exp: now + STATE_COOKIE_TTL_SECS,
        })
    }

    fn sign_pending_cookie(&self, profile: &GoogleProfile) -> AppResult<String> {
        let now = now_secs();

        self.sign_oauth_cookie(&OAuthPendingClaims {
            google_id: profile.subject.clone(),
            google_email: profile.email.to_lowercase(),
            iat: now,
            exp: now + PENDING_COOKIE_TTL_SECS,
        })
    }

    fn verify_state_cookie(
        &self,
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

        if data.claims.purpose != "oauth_state" || data.claims.state != state_param {
            return Err(AppError::Unauthorized("OAuth state mismatch.".into()));
        }

        Ok(data.claims)
    }
}

struct SignInAccount {
    user_id: Uuid,
    email: String,
    mfa_required: bool,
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

/// An account for the email or the Google identity appeared after the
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
                action: AccountAction::Google,
                google: GoogleUse::Link,
            }),
            OAuthIntent::AccountAction {
                action_id: decoded,
                action: AccountAction::Google,
                google: GoogleUse::Link,
            } if decoded == action_id
        ));
        assert!(matches!(
            round_trip(OAuthIntent::Login { request: None }),
            OAuthIntent::Login { request: None }
        ));
    }

    #[test]
    fn state_without_intent_is_rejected() {
        let json = r#"{"state":"s","nonce":"n","purpose":"oauth_state","iat":0,"exp":0}"#;
        assert!(serde_json::from_str::<OAuthStateClaims>(json).is_err());
    }

    fn pending_token(secret: &[u8]) -> String {
        let now = now_secs();
        let claims = OAuthPendingClaims {
            google_id: "google-subject".into(),
            google_email: "user@example.com".into(),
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
    async fn account_action_results_return_to_the_actions_page() {
        let service = OAuthService::from_state(&AppState::for_tests());
        let issuer = &service.config.issuer;

        assert_eq!(
            service.account_action_url(AccountAction::Passkey, "second-factor", None),
            format!("{issuer}/account/passkey?google=second-factor")
        );
        assert_eq!(
            service.error_url(
                &ResultPage::AccountAction(AccountAction::Google),
                "google_account_taken"
            ),
            format!("{issuer}/account/google?google=error&reason=google_account_taken")
        );
        assert_eq!(
            service.error_url(&ResultPage::Login, "access_denied"),
            format!("{issuer}/?auth=error&reason=access_denied")
        );
    }
}
