use crate::{
    auth::{
        security_notice,
        token::{ACCOUNT_DELETED, ADMIN_REVOKE, TokenService},
    },
    common::email::SecurityNotice,
    error::{AppError, AppResult},
    mfa::service::disable_mfa,
    oidc::browser_session,
    state::AppState,
};
use shared::{
    locale::Locale,
    service::{
        AccessControlsDto, AccountProfileDto, AccountSecurityStatsDto, AccountSummaryDto,
        CredentialsExport, EmailVerification, ImportedAccount, LinkedAccount, PasskeyRecord,
        PasswordReset, RecoveryCodeRecord, SecurityEventEntry, Session, SignInDayDto,
        SignUpPreferences,
    },
};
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
            TokenService::from_state(&self.state)
                .revoke_all_for_user(&mut tx, user_id, ADMIN_REVOKE, None)
                .await?;
            browser_session::end_all_for_user(&mut *tx, user_id).await?;
        }

        tx.commit().await?;
        Ok(())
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

    pub async fn summaries(&self, ids: &[Uuid]) -> AppResult<Vec<AccountSummaryDto>> {
        let rows = sqlx::query_as!(
            AccountSummaryDto,
            r#"SELECT id, mfa_enabled AND mfa_secret IS NOT NULL AS "mfa_enabled!"
               FROM accounts WHERE id = ANY($1)"#,
            ids
        )
        .fetch_all(&self.state.db)
        .await?;

        Ok(rows)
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
                               FILTER (WHERE user_agent IS NOT NULL), '{}') AS "user_agents!"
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

        tx.commit().await?;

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
        })
    }
}

impl InternalService {
    /// Creates the accounts the API held before the split. An account that
    /// exists already is left alone, so the import can be repeated after it
    /// failed halfway.
    pub async fn import(&self, accounts: &[ImportedAccount]) -> AppResult<usize> {
        let mut imported = 0;

        for account in accounts {
            let mfa_secret = match &account.totp_secret {
                Some(secret) => Some(
                    self.state
                        .encryption
                        .encrypt(secret, &account.id.to_string())
                        .await?
                        .to_json(),
                ),
                None => None,
            };

            let mut tx = self.state.db.begin().await?;

            let created = sqlx::query!(
                r#"INSERT INTO accounts
                       (id, email, password_hash, mfa_enabled, mfa_secret, mfa_last_used_step,
                        language, suspended, last_login_at, created_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                   ON CONFLICT DO NOTHING"#,
                account.id,
                account.email,
                account.password_hash,
                mfa_secret.is_some(),
                mfa_secret,
                account.mfa_last_used_step,
                account.language.as_str(),
                account.suspended,
                account.last_login_at,
                account.created_at,
            )
            .execute(&mut *tx)
            .await?
            .rows_affected()
                == 1;

            if !created {
                continue;
            }

            if let Some(google) = &account.google {
                sqlx::query!(
                    r#"INSERT INTO oauth_accounts
                           (user_id, provider, provider_user_id, provider_email, linked_at)
                       VALUES ($1, 'google', $2, $3, $4)"#,
                    account.id,
                    google.provider_user_id,
                    google.provider_email,
                    google.linked_at,
                )
                .execute(&mut *tx)
                .await?;
            }

            for code in &account.recovery_codes {
                let hash = hex::decode(&code.code_hash)
                    .map_err(|_| AppError::bad_request("A recovery code hash is not hex."))?;
                sqlx::query!(
                    r#"INSERT INTO mfa_recovery_codes (user_id, code_hash, created_at, used_at)
                       VALUES ($1, $2, $3, $4)"#,
                    account.id,
                    hash,
                    code.created_at,
                    code.used_at,
                )
                .execute(&mut *tx)
                .await?;
            }

            tx.commit().await?;
            imported += 1;
        }

        Ok(imported)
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
