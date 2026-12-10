//! Confirming who the user is before a sensitive action ("sudo mode"), on
//! the page of an account action.
//!
//! A confirmation is as strong as signing in: the password together with the
//! second factor if the account has one, a passkey (which always verifies the
//! user), or Google or Apple followed by the second factor. It renews the session's
//! `authenticated_at`, which [`RecentAuth`](crate::common::extractors::RecentAuth)
//! accepts for [`REAUTH_WINDOW`](crate::config::REAUTH_WINDOW).

use crate::{
    auth::{
        security_notice,
        sign_in_methods::{self, SignInMethod},
        token::TokenService,
    },
    common::{
        account::SecondFactorProof, client::ClientInfo, extractors::AuthUser, lockout,
        password::verify_password,
    },
    error::{AppError, AppResult, AuthFailure},
    mfa::second_factor::{self, CodeCheck},
    oauth::provider::Provider,
    passkeys::service::PasskeyService,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::Utc;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;
use webauthn_rs::prelude::PublicKeyCredential;
use webauthn_rs_proto::PublicKeyCredentialRequestOptions;

/// Where a confirmation with Google or Apple stands once the provider has
/// answered.
pub enum FederatedReauth {
    Confirmed,
    /// The account has a second factor, which the user enters next.
    SecondFactorPending,
}

pub struct ReauthService {
    state: AppState,
    tokens: TokenService,
}

impl ReauthService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
            tokens: TokenService::from_state(state),
        }
    }

    pub async fn with_password(
        &self,
        user: &AuthUser,
        password: String,
        second_factor: Option<&SecondFactorProof>,
        client: &ClientInfo,
    ) -> AppResult<()> {
        confirm_password(&self.state.db, user.user_id, password, client).await?;

        let methods = sign_in_methods::load(&self.state.db, user.user_id).await?;
        if methods.two_factor {
            let proof = second_factor.ok_or(AuthFailure::SecondFactorRequired)?;
            self.check_second_factor(user.user_id, proof, client)
                .await?;
        }

        self.confirm(
            user.user_id,
            user.session_id,
            SignInMethod::Password,
            client,
        )
        .await
    }

    pub async fn start_passkey(
        &self,
        user: &AuthUser,
    ) -> AppResult<(Uuid, PublicKeyCredentialRequestOptions)> {
        PasskeyService::from_state(&self.state)
            .start_bound_authentication(user.user_id)
            .await
    }

    pub async fn finish_passkey(
        &self,
        user: &AuthUser,
        challenge_id: Uuid,
        credential: &PublicKeyCredential,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let rejection = SecurityEvent::new(SecurityEventKind::ReauthFailed)
            .user(user.user_id)
            .client(client)
            .metadata(json!({
                "method": SignInMethod::Passkey.as_str(),
                "reason": "passkey_rejected",
            }));
        PasskeyService::from_state(&self.state)
            .finish_bound_authentication(user.user_id, challenge_id, credential, rejection)
            .await?;

        self.confirm(user.user_id, user.session_id, SignInMethod::Passkey, client)
            .await
    }

    /// Confirms the user with the Google account or Apple ID linked to them,
    /// once the provider vouched for `subject`. An account with a second
    /// factor still owes it ([`Self::finish_federated`]).
    pub async fn with_provider(
        &self,
        user: &AuthUser,
        provider: Provider,
        subject: &str,
        client: &ClientInfo,
    ) -> AppResult<FederatedReauth> {
        let Some(account) = sqlx::query!(
            r#"SELECT u.mfa_enabled AND u.mfa_secret IS NOT NULL AS "two_factor!"
               FROM accounts u
               JOIN oauth_accounts o ON o.user_id = u.id
               WHERE u.id = $1 AND o.provider = $2 AND o.provider_user_id = $3"#,
            user.user_id,
            provider.as_str(),
            subject
        )
        .fetch_optional(&self.state.db)
        .await?
        else {
            SecurityEvent::new(SecurityEventKind::ReauthFailed)
                .user(user.user_id)
                .client(client)
                .metadata(json!({
                    "method": provider.sign_in_method().as_str(),
                    "reason": format!("{}_account_mismatch", provider.as_str()),
                }))
                .record(&self.state.db)
                .await?;
            return Err(AuthFailure::InvalidCredentials.into());
        };

        if account.two_factor {
            return Ok(FederatedReauth::SecondFactorPending);
        }

        self.confirm(
            user.user_id,
            user.session_id,
            provider.sign_in_method(),
            client,
        )
        .await?;
        Ok(FederatedReauth::Confirmed)
    }

    /// Completes a confirmation with Google or Apple by the account's second
    /// factor. The caller makes sure the provider confirmed the user first.
    pub async fn finish_federated(
        &self,
        user: &AuthUser,
        provider: Provider,
        proof: &SecondFactorProof,
        client: &ClientInfo,
    ) -> AppResult<()> {
        self.check_second_factor(user.user_id, proof, client)
            .await?;

        self.confirm(
            user.user_id,
            user.session_id,
            provider.sign_in_method(),
            client,
        )
        .await
    }

    async fn check_second_factor(
        &self,
        user_id: Uuid,
        proof: &SecondFactorProof,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let check = second_factor::check(
            &self.state.db,
            self.state.second_factor_keys(),
            user_id,
            proof,
            client,
        )
        .await?;

        let CodeCheck::Accepted(verified) = check else {
            return Err(AuthFailure::InvalidSecondFactor.into());
        };

        if let Some(event) = verified.security_notice() {
            security_notice::notify(&self.state.db, &self.state.email, user_id, event);
        }

        Ok(())
    }

    /// Marks the session as just authenticated.
    async fn confirm(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        method: SignInMethod,
        client: &ClientInfo,
    ) -> AppResult<()> {
        self.tokens.confirm_identity(user_id, session_id).await?;

        SecurityEvent::new(SecurityEventKind::Reauth)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "method": method.as_str(), "sessionId": session_id }))
            .record(&self.state.db)
            .await?;

        Ok(())
    }
}

/// Checks the password of a signed-in user who confirms who they are. Wrong
/// passwords count per account under the same growing lock as second-factor
/// codes, so a stolen session cannot guess the password at the per-IP rate.
/// The row lock keeps parallel guesses from all slipping in before the counter
/// rises; holding it while hashing is fine here, as only a session can get
/// this far.
pub async fn confirm_password(
    db: &PgPool,
    user_id: Uuid,
    password: String,
    client: &ClientInfo,
) -> AppResult<()> {
    let mut tx = db.begin().await?;

    let user = sqlx::query!(
        r#"SELECT password_hash, reauth_failed_attempts, reauth_locked_until
           FROM accounts WHERE id = $1 FOR UPDATE"#,
        user_id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AppError::TokenExpired)?;

    let now = Utc::now();
    let counter = lockout::Counter {
        misses: user.reauth_failed_attempts,
        locked_until: user.reauth_locked_until,
    };
    if let Some(retry_after) = counter.locked_for(now) {
        return Err(AppError::ReauthLocked { retry_after });
    }

    let Some(hash) = user.password_hash else {
        return Err(AuthFailure::IncorrectPassword.into());
    };

    if verify_password(password, hash).await? {
        sqlx::query!(
            r#"UPDATE accounts SET reauth_failed_attempts = 0, reauth_locked_until = NULL
               WHERE id = $1"#,
            user_id
        )
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        return Ok(());
    }

    let counter = counter.after_miss(now);
    let lock = counter.locked_for(now);

    sqlx::query!(
        r#"UPDATE accounts SET reauth_failed_attempts = $2, reauth_locked_until = $3 WHERE id = $1"#,
        user_id,
        counter.misses,
        counter.locked_until
    )
    .execute(&mut *tx)
    .await?;

    SecurityEvent::new(SecurityEventKind::ReauthFailed)
        .user(user_id)
        .client(client)
        .metadata(json!({ "method": SignInMethod::Password.as_str(), "reason": "wrong_password" }))
        .record(&mut *tx)
        .await?;

    if let Some(lock) = lock {
        SecurityEvent::new(SecurityEventKind::ReauthLocked)
            .user(user_id)
            .client(client)
            .metadata(lockout::describe(counter.misses, lock))
            .record(&mut *tx)
            .await?;
    }

    tx.commit().await?;

    Err(match lock {
        Some(retry_after) => AppError::ReauthLocked { retry_after },
        None => AuthFailure::IncorrectPassword.into(),
    })
}
