use crate::{
    agents::service::AgentService,
    auth::{
        security_notice,
        token::{ACCOUNT_DELETED, ADMIN_REVOKE, TokenService},
    },
    common::{email::SecurityNotice, locale::Locale},
    error::{AppError, AppResult},
    internal::dto::{
        AccessControlsDto, AccountProfileDto, AccountSecurityStatsDto, AccountSignInDto,
        AlertEmailDto, CredentialsExport, EmailChange, EmailVerification, LinkedAccount,
        PasskeyRecord, PasswordReset, RecoveryCodeRecord, SecurityEventEntry, Session,
        SignInDayDto, SignUpPreferences,
    },
    mfa::service::disable_mfa,
    oidc::browser_session,
    state::AppState,
};
use sqlx::PgConnection;
use uuid::Uuid;

/// How many days of sign-ins the superadmin overview may ask for at once.
const MAX_SIGN_IN_DAYS: i32 = 366;

pub struct InternalService {
    state: AppState,
}

impl InternalService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    pub async fn profile(&self, user_id: Uuid) -> AppResult<AccountProfileDto> {
        let row = sqlx::query!(
            r#"SELECT email, created_at, sign_up_preferences FROM accounts WHERE id = $1"#,
            user_id
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or_else(account_not_found)?;

        Ok(AccountProfileDto {
            email: row.email,
            created_at: row.created_at,
            sign_up_preferences: serde_json::from_value::<SignUpPreferences>(
                row.sign_up_preferences,
            )
            .unwrap_or_default(),
        })
    }

    pub async fn set_language(&self, user_id: Uuid, language: Locale) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE accounts SET language = $2 WHERE id = $1 AND language <> $2"#,
            user_id,
            language.as_str()
        )
        .execute(&self.state.db)
        .await?;

        Ok(())
    }

    /// Bans in the API suspend the account here: it can neither sign in nor
    /// refresh, and every session and browser sign-in ends now.
    pub async fn set_suspended(&self, user_id: Uuid, suspended: bool) -> AppResult<()> {
        let mut tx = self.state.db.begin().await?;

        let found = sqlx::query!(
            r#"UPDATE accounts SET suspended = $2 WHERE id = $1"#,
            user_id,
            suspended
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if found == 0 {
            return Err(account_not_found());
        }

        if suspended {
            self.end_all_access(&mut tx, user_id).await?;
        }

        tx.commit().await?;
        Ok(())
    }

    /// Signs the account out everywhere, AI assistants included.
    pub async fn end_sessions(&self, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.state.db.begin().await?;

        // Locked, so a suspension or deletion running alongside takes turns.
        sqlx::query!(
            r#"SELECT id FROM accounts WHERE id = $1 FOR UPDATE"#,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(account_not_found)?;
        self.end_all_access(&mut tx, user_id).await?;

        tx.commit().await?;
        Ok(())
    }

    /// Every session and browser sign-in of the account ends.
    async fn end_all_access(&self, conn: &mut PgConnection, user_id: Uuid) -> AppResult<()> {
        TokenService::from_state(&self.state)
            .revoke_all_for_user(conn, user_id, ADMIN_REVOKE, None)
            .await?;
        browser_session::end_all_for_user(&mut *conn, user_id).await
    }

    /// A superadmin's deletion. An account already gone counts as deleted,
    /// so the API can repeat a deletion that failed halfway.
    pub async fn delete(&self, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.state.db.begin().await?;

        TokenService::from_state(&self.state)
            .revoke_all_for_user(&mut tx, user_id, ACCOUNT_DELETED, None)
            .await?;
        sqlx::query!(r#"DELETE FROM accounts WHERE id = $1"#, user_id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        Ok(())
    }

    /// Support for a user who lost both their authenticator and their
    /// recovery codes. The user is told by email, so a reset they did not ask
    /// for cannot go unnoticed.
    pub async fn reset_two_factor(&self, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.state.db.begin().await?;

        if !disable_mfa(&mut tx, user_id).await? {
            return Err(AppError::bad_request(
                "Two-factor authentication is not enabled for this user.",
            ));
        }
        tx.commit().await?;

        security_notice::notify(
            &self.state.db,
            &self.state.email,
            user_id,
            SecurityNotice::TwoFactorResetBySupport,
        );

        Ok(())
    }

    pub async fn end_session(&self, user_id: Uuid, session_id: Uuid) -> AppResult<()> {
        let mut tx = self.state.db.begin().await?;

        let ended = TokenService::from_state(&self.state)
            .revoke_own_session(&mut tx, user_id, session_id, ADMIN_REVOKE)
            .await?;
        if !ended {
            return Err(AppError::not_found("Session not found."));
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn sign_in_methods(&self, user_id: Uuid) -> AppResult<AccountSignInDto> {
        sqlx::query_as!(
            AccountSignInDto,
            r#"SELECT a.password_hash IS NOT NULL AS "has_password!",
                      ARRAY(SELECT o.provider::text FROM oauth_accounts o
                            WHERE o.user_id = a.id
                            ORDER BY 1) AS "providers!",
                      (SELECT count(*) FROM passkeys p
                       WHERE p.user_id = a.id) AS "passkey_count!",
                      a.mfa_enabled AND a.mfa_secret IS NOT NULL AS "mfa_enabled!",
                      (SELECT count(*) FROM mfa_recovery_codes c
                       WHERE c.user_id = a.id AND c.used_at IS NULL) AS "recovery_codes_left!",
                      -- GREATEST skips unset locks, and the latest one holds
                      -- whenever any of them does.
                      CASE WHEN GREATEST(a.password_locked_until, a.mfa_locked_until,
                                         a.reauth_locked_until) > now()
                           THEN GREATEST(a.password_locked_until, a.mfa_locked_until,
                                         a.reauth_locked_until)
                      END AS "locked_until?",
                      (SELECT count(*) FROM agent_grants g
                       WHERE g.user_id = a.id
                         AND EXISTS (SELECT 1 FROM refresh_tokens r
                                     WHERE r.user_id = g.user_id AND r.client_id = g.client_id
                                       AND r.revoked_at IS NULL AND r.expires_at > now())
                      ) AS "assistant_count!"
               FROM accounts a
               WHERE a.id = $1"#,
            user_id
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or_else(account_not_found)
    }

    /// One scan of the accounts, with the passkey and Google lookups served by
    /// the indexes on `user_id`.
    pub async fn security_stats(&self) -> AppResult<AccountSecurityStatsDto> {
        let row = sqlx::query!(
            r#"SELECT COUNT(*) FILTER (WHERE NOT mfa AND NOT passkey) AS "neither!",
                      COUNT(*) FILTER (WHERE mfa AND NOT passkey) AS "mfa_only!",
                      COUNT(*) FILTER (WHERE passkey AND NOT mfa) AS "passkey_only!",
                      COUNT(*) FILTER (WHERE mfa AND passkey) AS "both!",
                      COUNT(*) FILTER (WHERE NOT google) AS "not_linked!",
                      COUNT(*) FILTER (WHERE google AND password) AS "linked!",
                      COUNT(*) FILTER (WHERE google AND NOT password) AS "google_only!"
               FROM (SELECT a.mfa_enabled AND a.mfa_secret IS NOT NULL AS mfa,
                            a.password_hash IS NOT NULL AS password,
                            EXISTS (SELECT 1 FROM passkeys p WHERE p.user_id = a.id) AS passkey,
                            EXISTS (SELECT 1 FROM oauth_accounts o
                                    WHERE o.user_id = a.id AND o.provider = 'google') AS google
                     FROM accounts a) accounts"#
        )
        .fetch_one(&self.state.db)
        .await?;

        Ok(AccountSecurityStatsDto {
            neither: row.neither,
            mfa_only: row.mfa_only,
            passkey_only: row.passkey_only,
            both: row.both,
            google_not_linked: row.not_linked,
            google_linked: row.linked,
            google_only: row.google_only,
        })
    }

    /// Sign-ins of the last `days` days that had any, oldest first.
    pub async fn sign_in_days(&self, days: i32) -> AppResult<Vec<SignInDayDto>> {
        let days = days.clamp(1, MAX_SIGN_IN_DAYS);
        let rows = sqlx::query_as!(
            SignInDayDto,
            r#"SELECT created_at::date AS "day!",
                      COUNT(*) FILTER (WHERE outcome = 'success') AS "succeeded!",
                      COUNT(*) FILTER (WHERE outcome = 'failure') AS "failed!"
               FROM security_events
               WHERE event_type = 'auth:sign_in'
                 AND created_at >= current_date - ($1 - 1)
               GROUP BY 1
               ORDER BY 1"#,
            days
        )
        .fetch_all(&self.state.db)
        .await?;

        Ok(rows)
    }

    /// An error only if nobody got one: the API then asks again, and whoever
    /// did get it would get it twice.
    pub async fn send_alert_emails(&self, alert: &AlertEmailDto) -> AppResult<()> {
        let addresses = sqlx::query_scalar!(
            r#"SELECT email FROM accounts WHERE id = ANY($1)"#,
            &alert.recipients
        )
        .fetch_all(&self.state.db)
        .await?;

        let mut failure = None;
        let mut sent = 0;
        for address in &addresses {
            match self.state.email.send_alert(address, &alert.lines).await {
                Ok(()) => sent += 1,
                Err(e) => {
                    tracing::warn!("Alert not sent to a superadmin: {e}");
                    failure = Some(e);
                }
            }
        }
        match failure {
            Some(e) if sent == 0 => Err(e),
            _ => Ok(()),
        }
    }

    pub async fn set_access_controls(&self, controls: AccessControlsDto) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE access_controls SET registration_paused = $1, shutdown = $2"#,
            controls.registration_paused,
            controls.shutdown
        )
        .execute(&self.state.db)
        .await?;

        Ok(())
    }

    /// Everything stored here about `user_id`, read from one snapshot so the
    /// parts agree with each other.
    pub async fn credentials_export(&self, user_id: Uuid) -> AppResult<CredentialsExport> {
        let mut tx = self.state.db.begin().await?;

        sqlx::query!("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .execute(&mut *tx)
            .await?;

        let account = sqlx::query!(
            r#"SELECT email, password_hash IS NOT NULL AS "has_password!",
                      mfa_enabled, mfa_failed_attempts, mfa_locked_until,
                      password_failed_attempts, password_locked_until,
                      reauth_failed_attempts, reauth_locked_until, last_login_at
               FROM accounts WHERE id = $1"#,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(account_not_found)?;

        let linked_accounts = sqlx::query_as!(
            LinkedAccount,
            r#"SELECT provider, provider_user_id, provider_email, linked_at
               FROM oauth_accounts
               WHERE user_id = $1
               ORDER BY linked_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let sessions = sqlx::query_as!(
            Session,
            r#"SELECT family_id AS id,
                      min(issued_at) AS "started_at!",
                      max(last_used_at) AS "last_used_at!",
                      max(expires_at) AS "expires_at!",
                      max(revoked_at) AS "revoked_at?",
                      (array_agg(revoked_reason ORDER BY issued_at DESC))[1] AS "revoked_reason?",
                      COALESCE(array_agg(DISTINCT host(ip_address))
                               FILTER (WHERE ip_address IS NOT NULL), '{}') AS "ip_addresses!",
                      COALESCE(array_agg(DISTINCT user_agent)
                               FILTER (WHERE user_agent IS NOT NULL), '{}') AS "user_agents!",
                      max(app_platform) AS "app_platform?",
                      COALESCE(array_agg(DISTINCT app_version)
                               FILTER (WHERE app_version IS NOT NULL), '{}') AS "app_versions!"
               FROM refresh_tokens
               WHERE user_id = $1
               GROUP BY family_id
               ORDER BY min(issued_at)"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let passkeys = sqlx::query_as!(
            PasskeyRecord,
            r#"SELECT name, encode(credential_id, 'hex') AS "credential_id!", created_at, last_used_at
               FROM passkeys
               WHERE user_id = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let recovery_codes = sqlx::query_as!(
            RecoveryCodeRecord,
            r#"SELECT created_at, used_at
               FROM mfa_recovery_codes
               WHERE user_id = $1
               ORDER BY created_at, used_at NULLS LAST"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        // Where someone else acted on the account, the address and browser
        // are theirs and stay out.
        let events = sqlx::query_as!(
            SecurityEventEntry,
            r#"SELECT event_type, outcome,
                      CASE WHEN actor_id IS NULL OR actor_id = $1
                           THEN host(ip_address) END AS "ip_address?",
                      CASE WHEN actor_id IS NULL OR actor_id = $1
                           THEN user_agent END AS "user_agent?",
                      NULL::uuid AS group_id, metadata, created_at
               FROM security_events
               WHERE user_id = $1 OR actor_id = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let password_resets = sqlx::query_as!(
            PasswordReset,
            r#"SELECT created_at, expires_at, used, attempts
               FROM password_resets
               WHERE email = $1
               ORDER BY created_at"#,
            account.email
        )
        .fetch_all(&mut *tx)
        .await?;

        let email_verifications = sqlx::query_as!(
            EmailVerification,
            r#"SELECT created_at, expires_at
               FROM verifications
               WHERE email = $1
               ORDER BY created_at"#,
            account.email
        )
        .fetch_all(&mut *tx)
        .await?;

        let email_changes = sqlx::query_as!(
            EmailChange,
            r#"SELECT email AS new_email, created_at, expires_at, used, attempts
               FROM email_changes
               WHERE user_id = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        tx.commit().await?;

        let connected_agents = AgentService::from_state(&self.state)
            .list_connected(user_id)
            .await?
            .agents;

        Ok(CredentialsExport {
            has_password: account.has_password,
            mfa_enabled: account.mfa_enabled,
            mfa_failed_attempts: account.mfa_failed_attempts,
            mfa_locked_until: account.mfa_locked_until,
            password_failed_attempts: account.password_failed_attempts,
            password_locked_until: account.password_locked_until,
            reauth_failed_attempts: account.reauth_failed_attempts,
            reauth_locked_until: account.reauth_locked_until,
            last_login_at: account.last_login_at,
            linked_accounts,
            passkeys,
            recovery_codes,
            sessions,
            events,
            password_resets,
            email_verifications,
            email_changes,
            connected_agents,
        })
    }
}

fn account_not_found() -> AppError {
    AppError::not_found("Account not found.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_up_preferences_tolerate_what_older_sign_ups_stored() {
        let stored = serde_json::json!({ "theme": "dark", "language": "en", "extra": 1 });
        let preferences: SignUpPreferences = serde_json::from_value(stored).unwrap();
        assert_eq!(preferences.language, Some(Locale::En));

        let empty: SignUpPreferences = serde_json::from_value(serde_json::json!({})).unwrap();
        assert!(empty.theme.is_none() && empty.language.is_none());
    }
}
