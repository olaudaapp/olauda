//! Account actions: security changes the app hands over to this server, so
//! that whatever the user enters for them (a password, a code, a passkey,
//! Google, Apple) reaches only this server, never the API or the app.
//!
//! The API asks for an action for the user and the session it acts in and
//! gets a link with a ticket. The browser that opens it redeems the ticket
//! once and continues with a cookie of this origin; the auth client shows the
//! action's page, and its outcome goes back to the app.
//!
//! The link opens in any browser, so whoever asked for it could send it to
//! somebody else, whose Google account, passkey or address would then open
//! the sender's account. What the user enters therefore counts only in the
//! owner's own browser: the one the session was signed in with, or one where
//! the user confirmed who they are. The native apps open the browser they
//! signed in with, so this holds for them without the app's help.

use super::dto::{
    AccountAction, AccountActionExitDto, AccountActionOutcome, AccountActionStateDto,
};
use crate::{
    auth::sign_in_methods,
    common::extractors::{AuthUser, load_session, recent_until},
    config::{
        ACCOUNT_ACTION_COOKIE, ACCOUNT_ACTION_TICKET_TTL, ACCOUNT_ACTION_TTL, REAUTH_PENDING_TTL,
        chrono_ttl,
    },
    error::{AppError, AppResult},
    oauth::provider::Provider,
    oidc::browser_session,
    state::AppState,
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::{DateTime, Utc};
use sha2::{Digest, Sha256};
use url::Url;
use uuid::Uuid;

/// Far longer than any address of the app, and a bound on what is parsed.
const MAX_RETURN_URL_LEN: usize = 2048;

/// The page of an account action that is taking place, with the user and the
/// session it was asked for. The session is read anew each time, so an action
/// ends with its session.
#[derive(Debug, Clone)]
pub struct ActiveAccountAction {
    pub id: Uuid,
    pub action: AccountAction,
    pub user: AuthUser,
    pub return_url: String,
    /// The browser is the owner's own, not one the link was sent to.
    own_browser: bool,
    second_factor_due_until: Option<DateTime<Utc>>,
    second_factor_due_after: Option<Provider>,
}

impl ActiveAccountAction {
    /// Refuses a step that belongs to another action, so the page of one
    /// action cannot be used for another, and one in a browser the link may
    /// have been sent to.
    pub fn require(&self, action: AccountAction) -> AppResult<()> {
        if self.action != action {
            return Err(AppError::forbidden("This page is for another action."));
        }
        if self.action.needs_confirmation() && !self.own_browser {
            return Err(AppError::ReauthRequired);
        }
        Ok(())
    }

    /// Whether the user has to confirm who they are before the action.
    fn confirmation_due(&self) -> bool {
        self.action.needs_confirmation()
            && (!self.own_browser || recent_until(&self.user).is_none())
    }

    /// Refuses a step that adds a way into the account before the session
    /// was confirmed.
    pub fn require_recent_sign_in(&self) -> AppResult<()> {
        if recent_until(&self.user).is_some() {
            Ok(())
        } else {
            Err(AppError::ReauthRequired)
        }
    }

    /// The provider that confirmed the user, while the account's second
    /// factor is due after it.
    pub fn second_factor_due_after(&self) -> Option<Provider> {
        self.second_factor_due_until
            .filter(|until| *until > Utc::now())
            .and(self.second_factor_due_after)
    }
}

pub struct AccountActionService {
    state: AppState,
}

impl AccountActionService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    /// The link that opens the action's page, for the user and session the
    /// API acts for.
    pub async fn start(
        &self,
        user: &AuthUser,
        action: AccountAction,
        return_url: &str,
    ) -> AppResult<String> {
        self.ensure_returns_to_app(return_url)?;

        let ticket = random_token();
        let now = Utc::now();
        sqlx::query!(
            r#"INSERT INTO account_actions
                (ticket_hash, ticket_expires_at, user_id, family_id, action, return_to,
                 expires_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7)"#,
            hash(&ticket),
            now + chrono_ttl(ACCOUNT_ACTION_TICKET_TTL),
            user.user_id,
            user.session_id,
            action.as_str(),
            serde_json::Value::from(return_url),
            now + chrono_ttl(ACCOUNT_ACTION_TTL),
        )
        .execute(&self.state.db)
        .await?;

        Ok(format!(
            "{}/auth/account-action?ticket={ticket}",
            self.state.config.issuer
        ))
    }

    /// The outcome only ever goes to the app, whatever the API was asked.
    fn ensure_returns_to_app(&self, return_url: &str) -> AppResult<()> {
        // Only a web address is its own origin: the origin of a `blob:`
        // address is resolved from the address it wraps, nested as deep as
        // the caller likes, so it is never asked for.
        let on_app_origin = return_url.len() <= MAX_RETURN_URL_LEN
            && Url::parse(return_url).is_ok_and(|url| {
                matches!(url.scheme(), "https" | "http")
                    && url.origin().ascii_serialization() == self.state.config.app_origin
            });
        if on_app_origin {
            Ok(())
        } else {
            Err(AppError::bad_request(
                "An account action returns to the app only.",
            ))
        }
    }

    /// Redeems a ticket for the browser that opened its link. `None` when the
    /// ticket was used or expired. The browser is the owner's own if it holds
    /// the sign-in the session came from, or an earlier action of the session
    /// that was.
    pub async fn open(
        &self,
        jar: CookieJar,
        ticket: &str,
    ) -> AppResult<Option<(CookieJar, AccountAction)>> {
        let token = random_token();
        let browser_session = browser_session::current(&self.state.db, &jar).await?;
        let earlier = jar.get(ACCOUNT_ACTION_COOKIE).map(|c| hash(c.value()));
        let action = sqlx::query_scalar!(
            r#"UPDATE account_actions a
               SET ticket_hash = NULL, cookie_hash = $2,
                   own_browser = EXISTS (
                       SELECT 1 FROM refresh_tokens t
                       WHERE t.family_id = a.family_id AND t.browser_session_id = $3
                   ) OR EXISTS (
                       SELECT 1 FROM account_actions e
                       WHERE e.cookie_hash = $4 AND e.family_id = a.family_id
                         AND e.own_browser AND e.expires_at > now()
                   )
               WHERE ticket_hash = $1 AND ticket_expires_at > now() AND expires_at > now()
               RETURNING action"#,
            hash(ticket),
            hash(&token),
            browser_session.map(|session| session.id),
            earlier,
        )
        .fetch_optional(&self.state.db)
        .await?;

        Ok(action
            .as_deref()
            .and_then(AccountAction::parse)
            .map(|action| (jar.add(cookie(token)), action)))
    }

    /// The action the browser's cookie names, while it and its session last.
    pub async fn active(&self, jar: &CookieJar) -> AppResult<ActiveAccountAction> {
        let token = jar
            .get(ACCOUNT_ACTION_COOKIE)
            .map(|c| c.value())
            .ok_or(AppError::AccountActionExpired)?;

        let row = sqlx::query!(
            r#"SELECT id FROM account_actions
               WHERE cookie_hash = $1 AND ended_at IS NULL AND expires_at > now()"#,
            hash(token)
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or(AppError::AccountActionExpired)?;

        self.by_id(row.id).await
    }

    /// The action a round trip to Google or Apple started from, which the browser's
    /// state cookie vouches for.
    pub async fn by_id(&self, id: Uuid) -> AppResult<ActiveAccountAction> {
        let row = sqlx::query!(
            r#"SELECT user_id, family_id, action, return_to, own_browser,
                      second_factor_due_until, second_factor_due_after
               FROM account_actions
               WHERE id = $1 AND ended_at IS NULL AND expires_at > now()"#,
            id
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or(AppError::AccountActionExpired)?;

        let action = AccountAction::parse(&row.action)
            .ok_or_else(|| AppError::internal(format!("Unknown account action {}", row.action)))?;
        let return_url = row
            .return_to
            .as_str()
            .ok_or_else(|| AppError::internal("Unreadable account action return"))?
            .to_owned();
        let user = load_session(&self.state.db, row.user_id, row.family_id)
            .await?
            .ok_or(AppError::AccountActionExpired)?;

        Ok(ActiveAccountAction {
            id,
            action,
            user,
            return_url,
            own_browser: row.own_browser,
            second_factor_due_until: row.second_factor_due_until,
            second_factor_due_after: row
                .second_factor_due_after
                .as_deref()
                .and_then(Provider::parse),
        })
    }

    pub async fn describe(&self, active: &ActiveAccountAction) -> AppResult<AccountActionStateDto> {
        let email = sqlx::query_scalar!(
            r#"SELECT email FROM accounts WHERE id = $1"#,
            active.user.user_id
        )
        .fetch_one(&self.state.db)
        .await?;

        Ok(AccountActionStateDto {
            action: active.action,
            email,
            methods: sign_in_methods::load(&self.state.db, active.user.user_id).await?,
            confirmation_due: active.confirmation_due(),
            second_factor_due_after: active.second_factor_due_after(),
        })
    }

    /// Google or Apple confirmed the user; the account's second factor
    /// follows on the page.
    pub async fn await_second_factor(
        &self,
        active: &ActiveAccountAction,
        confirmed_by: Provider,
    ) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE account_actions
               SET second_factor_due_until = $2, second_factor_due_after = $3
               WHERE id = $1"#,
            active.id,
            Utc::now() + chrono_ttl(REAUTH_PENDING_TTL),
            confirmed_by.as_str(),
        )
        .execute(&self.state.db)
        .await?;
        Ok(())
    }

    /// The user confirmed who they are on the page, which makes the browser
    /// their own.
    pub async fn confirmed(&self, active: &ActiveAccountAction) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE account_actions
               SET own_browser = true, second_factor_due_until = NULL, second_factor_due_after = NULL
               WHERE id = $1"#,
            active.id,
        )
        .execute(&self.state.db)
        .await?;
        Ok(())
    }

    /// Ends the action and says where its outcome goes. The browser keeps its
    /// cookie, which opens nothing any more but tells the next action whether
    /// the browser is the owner's own.
    pub async fn exit(
        &self,
        active: &ActiveAccountAction,
        outcome: AccountActionOutcome,
    ) -> AppResult<AccountActionExitDto> {
        sqlx::query!(
            r#"UPDATE account_actions SET ended_at = now() WHERE id = $1"#,
            active.id
        )
        .execute(&self.state.db)
        .await?;

        let return_url = with_outcome(&active.return_url, active.action, outcome)?;
        Ok(AccountActionExitDto {
            action: active.action,
            outcome,
            return_url,
        })
    }
}

/// The return address with the outcome in its query, where the app reads it.
fn with_outcome(
    return_url: &str,
    action: AccountAction,
    outcome: AccountActionOutcome,
) -> AppResult<String> {
    let mut url = Url::parse(return_url).map_err(|e| AppError::internal(e.to_string()))?;
    url.query_pairs_mut()
        .append_pair("accountAction", action.as_str())
        .append_pair("outcome", outcome.as_str());
    Ok(url.into())
}

fn cookie(value: String) -> Cookie<'static> {
    let mut c = Cookie::new(ACCOUNT_ACTION_COOKIE, value);
    c.set_http_only(true);
    c.set_secure(true);
    c.set_path("/");
    // Lax: the cookie has to come along when Google or Apple sends the
    // browser back.
    c.set_same_site(SameSite::Lax);
    c.set_max_age(cookie::time::Duration::seconds(
        chrono_ttl(ACCOUNT_ACTION_TTL).num_seconds(),
    ));
    c
}

fn random_token() -> String {
    BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

fn hash(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn just_confirmed(action: AccountAction, own_browser: bool) -> ActiveAccountAction {
        ActiveAccountAction {
            id: Uuid::new_v4(),
            action,
            user: AuthUser {
                user_id: Uuid::new_v4(),
                session_id: Uuid::new_v4(),
                authenticated_at: Utc::now(),
            },
            return_url: String::new(),
            own_browser,
            second_factor_due_until: None,
            second_factor_due_after: None,
        }
    }

    /// The sender's session is as fresh as can be; the browser still isn't
    /// theirs.
    #[test]
    fn a_sent_link_takes_nothing_before_a_confirmation() {
        for action in [
            AccountAction::Email,
            AccountAction::TwoFactor,
            AccountAction::RecoveryCodes,
            AccountAction::Passkey,
            AccountAction::Google,
            AccountAction::Apple,
        ] {
            let sent = just_confirmed(action, false);
            assert!(matches!(
                sent.require(action),
                Err(AppError::ReauthRequired)
            ));
            assert!(sent.confirmation_due());

            let own = just_confirmed(action, true);
            assert!(own.require(action).is_ok());
            assert!(!own.confirmation_due());
        }
        // Takes the current password or a code mailed to the account.
        let password = just_confirmed(AccountAction::Password, false);
        assert!(password.require(AccountAction::Password).is_ok());
    }

    #[test]
    fn a_link_carries_the_outcome_and_keeps_its_query() {
        let back = with_outcome(
            "https://app.example.com/settings/security?tab=a",
            AccountAction::Passkey,
            AccountActionOutcome::Done,
        )
        .unwrap();

        assert_eq!(
            back,
            "https://app.example.com/settings/security?tab=a&accountAction=passkey&outcome=done"
        );
    }

    #[tokio::test]
    async fn only_the_app_is_returned_to() {
        let service = AccountActionService::from_state(&AppState::for_tests());
        let app = &service.state.config.app_origin;

        assert!(
            service
                .ensure_returns_to_app(&format!("{app}/app/callback"))
                .is_ok()
        );
        for elsewhere in [
            "https://evil.example/app/callback".to_owned(),
            format!("{app}.evil.example/"),
            format!("blob:{app}/app/callback"),
            format!("{app}/{}", "a".repeat(MAX_RETURN_URL_LEN)),
            "javascript:alert(1)".to_owned(),
            "/relative".to_owned(),
        ] {
            assert!(
                service.ensure_returns_to_app(&elsewhere).is_err(),
                "{elsewhere} was accepted"
            );
        }
    }

    /// Resolving the origin of nested `blob:` addresses recursed until the
    /// stack overflowed and took the whole server down.
    #[tokio::test]
    async fn nested_blob_addresses_are_refused_without_resolving_them() {
        let service = AccountActionService::from_state(&AppState::for_tests());
        let app = &service.state.config.app_origin;
        let nested = format!("{}{app}/", "blob:".repeat(12_000));

        assert!(service.ensure_returns_to_app(&nested).is_err());
    }
}
