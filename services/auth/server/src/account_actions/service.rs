//! Account actions: security changes the app hands over to this server, so
//! that whatever the user enters for them (a password, a code, a passkey,
//! Google or Apple) reaches only this server, never the API or the app.
//!
//! The API asks for an action for the user and the session it acts in and
//! gets a link with a ticket. The browser that opens it redeems the ticket
//! once and continues with a cookie of this origin; the auth client shows the
//! action's page, and its outcome goes back to the app.

use super::dto::{
    AccountAction, AccountActionExitDto, AccountActionOutcome, AccountActionReturn,
    AccountActionStateDto,
};
use crate::{
    auth::sign_in_methods,
    common::extractors::{AuthUser, load_session, recent_until},
    config::{
        ACCOUNT_ACTION_COOKIE, ACCOUNT_ACTION_TICKET_TTL, ACCOUNT_ACTION_TTL, REAUTH_PENDING_TTL,
        chrono_ttl,
    },
    error::{AppError, AppResult},
    oauth::provider::IdentityProvider,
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

/// The page of an account action that is taking place, with the user and the
/// session it was asked for. The session is read anew each time, so an action
/// ends with its session.
#[derive(Debug, Clone)]
pub struct ActiveAccountAction {
    pub id: Uuid,
    pub action: AccountAction,
    pub user: AuthUser,
    pub return_to: AccountActionReturn,
    second_factor_due: Option<SecondFactorDue>,
}

/// A provider confirmed the user, and the account's second factor follows.
#[derive(Debug, Clone, Copy)]
struct SecondFactorDue {
    after: IdentityProvider,
    until: DateTime<Utc>,
}

impl ActiveAccountAction {
    /// Refuses a step that belongs to another action, so the page of one
    /// action cannot be used for another.
    pub fn require(&self, action: AccountAction) -> AppResult<()> {
        if self.action == action {
            Ok(())
        } else {
            Err(AppError::forbidden("This page is for another action."))
        }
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

    /// The provider that confirmed the user, while the second factor is due.
    pub fn second_factor_due(&self) -> Option<IdentityProvider> {
        self.second_factor_due
            .filter(|due| due.until > Utc::now())
            .map(|due| due.after)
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
        return_to: &AccountActionReturn,
    ) -> AppResult<String> {
        self.ensure_returns_to_app(return_to)?;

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
            serde_json::to_value(return_to).map_err(|e| AppError::internal(e.to_string()))?,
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
    fn ensure_returns_to_app(&self, return_to: &AccountActionReturn) -> AppResult<()> {
        let AccountActionReturn::Link { url } = return_to else {
            return Ok(());
        };
        let on_app_origin = Url::parse(url)
            .is_ok_and(|url| url.origin().ascii_serialization() == self.state.config.app_origin);
        if on_app_origin {
            Ok(())
        } else {
            Err(AppError::bad_request(
                "An account action returns to the app only.",
            ))
        }
    }

    /// Redeems a ticket for the browser that opened its link. `None` when the
    /// ticket was used or expired.
    pub async fn open(
        &self,
        jar: CookieJar,
        ticket: &str,
    ) -> AppResult<Option<(CookieJar, AccountAction)>> {
        let token = random_token();
        let action = sqlx::query_scalar!(
            r#"UPDATE account_actions SET ticket_hash = NULL, cookie_hash = $2
               WHERE ticket_hash = $1 AND ticket_expires_at > now() AND expires_at > now()
               RETURNING action"#,
            hash(ticket),
            hash(&token),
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
            r#"SELECT id FROM account_actions WHERE cookie_hash = $1 AND expires_at > now()"#,
            hash(token)
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or(AppError::AccountActionExpired)?;

        self.by_id(row.id).await
    }

    /// The action a provider round trip started from, which the browser's
    /// state cookie vouches for.
    pub async fn by_id(&self, id: Uuid) -> AppResult<ActiveAccountAction> {
        let row = sqlx::query!(
            r#"SELECT user_id, family_id, action, return_to, second_factor_provider,
                      second_factor_due_until
               FROM account_actions WHERE id = $1 AND expires_at > now()"#,
            id
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or(AppError::AccountActionExpired)?;

        let action = AccountAction::parse(&row.action)
            .ok_or_else(|| AppError::internal(format!("Unknown account action {}", row.action)))?;
        let return_to = serde_json::from_value(row.return_to)
            .map_err(|e| AppError::internal(format!("Unreadable account action return: {e}")))?;
        let user = load_session(&self.state.db, row.user_id, row.family_id)
            .await?
            .ok_or(AppError::AccountActionExpired)?;
        let second_factor_due = row
            .second_factor_provider
            .as_deref()
            .and_then(IdentityProvider::parse)
            .zip(row.second_factor_due_until)
            .map(|(after, until)| SecondFactorDue { after, until });

        Ok(ActiveAccountAction {
            id,
            action,
            user,
            return_to,
            second_factor_due,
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
            confirmation_due: active.action.needs_confirmation()
                && recent_until(&active.user).is_none(),
            second_factor_due: active.second_factor_due(),
        })
    }

    /// `provider` confirmed the user; the account's second factor follows on
    /// the page.
    pub async fn await_second_factor(
        &self,
        active: &ActiveAccountAction,
        provider: IdentityProvider,
    ) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE account_actions
               SET second_factor_provider = $2, second_factor_due_until = $3
               WHERE id = $1"#,
            active.id,
            provider.as_str(),
            Utc::now() + chrono_ttl(REAUTH_PENDING_TTL),
        )
        .execute(&self.state.db)
        .await?;
        Ok(())
    }

    pub async fn second_factor_given(&self, active: &ActiveAccountAction) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE account_actions
               SET second_factor_provider = NULL, second_factor_due_until = NULL
               WHERE id = $1"#,
            active.id,
        )
        .execute(&self.state.db)
        .await?;
        Ok(())
    }

    /// Ends the action and says where its outcome goes.
    pub async fn exit(
        &self,
        jar: CookieJar,
        active: &ActiveAccountAction,
        outcome: AccountActionOutcome,
    ) -> AppResult<(CookieJar, AccountActionExitDto)> {
        sqlx::query!(r#"DELETE FROM account_actions WHERE id = $1"#, active.id)
            .execute(&self.state.db)
            .await?;

        let return_to = with_outcome(&active.return_to, active.action, outcome)?;
        Ok((
            jar.add(removal()),
            AccountActionExitDto {
                action: active.action,
                outcome,
                return_to,
            },
        ))
    }
}

/// The return with the outcome in a link's query, where the app reads it.
fn with_outcome(
    return_to: &AccountActionReturn,
    action: AccountAction,
    outcome: AccountActionOutcome,
) -> AppResult<AccountActionReturn> {
    let AccountActionReturn::Link { url } = return_to else {
        return Ok(AccountActionReturn::Opener);
    };
    let mut url = Url::parse(url).map_err(|e| AppError::internal(e.to_string()))?;
    url.query_pairs_mut()
        .append_pair("accountAction", action.as_str())
        .append_pair("outcome", outcome.as_str());
    Ok(AccountActionReturn::Link {
        url: url.to_string(),
    })
}

fn cookie(value: String) -> Cookie<'static> {
    let mut c = Cookie::new(ACCOUNT_ACTION_COOKIE, value);
    c.set_http_only(true);
    c.set_secure(true);
    c.set_path("/");
    // Lax: the cookie has to come along when a provider sends the browser
    // back.
    c.set_same_site(SameSite::Lax);
    c.set_max_age(cookie::time::Duration::seconds(
        chrono_ttl(ACCOUNT_ACTION_TTL).num_seconds(),
    ));
    c
}

fn removal() -> Cookie<'static> {
    let mut c = cookie(String::new());
    c.make_removal();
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

    #[test]
    fn a_link_carries_the_outcome_and_keeps_its_query() {
        let return_to = AccountActionReturn::Link {
            url: "https://app.example.com/settings/security?tab=a".to_owned(),
        };

        let back = with_outcome(
            &return_to,
            AccountAction::Passkey,
            AccountActionOutcome::Done,
        )
        .unwrap();

        assert_eq!(
            back,
            AccountActionReturn::Link {
                url: "https://app.example.com/settings/security?tab=a&accountAction=passkey&outcome=done"
                    .to_owned()
            }
        );
    }

    #[test]
    fn the_opener_gets_the_outcome_as_a_message() {
        let back = with_outcome(
            &AccountActionReturn::Opener,
            AccountAction::Confirm,
            AccountActionOutcome::Cancelled,
        )
        .unwrap();

        assert_eq!(back, AccountActionReturn::Opener);
    }

    #[tokio::test]
    async fn only_the_app_is_returned_to() {
        let service = AccountActionService::from_state(&AppState::for_tests());
        let app = &service.state.config.app_origin;

        let link = |url: String| AccountActionReturn::Link { url };
        assert!(
            service
                .ensure_returns_to_app(&link(format!("{app}/app/callback")))
                .is_ok()
        );
        assert!(
            service
                .ensure_returns_to_app(&AccountActionReturn::Opener)
                .is_ok()
        );
        for elsewhere in [
            "https://evil.example/app/callback".to_owned(),
            format!("{app}.evil.example/"),
            "javascript:alert(1)".to_owned(),
            "/relative".to_owned(),
        ] {
            assert!(
                service
                    .ensure_returns_to_app(&link(elsewhere.clone()))
                    .is_err(),
                "{elsewhere} was accepted"
            );
        }
    }
}
