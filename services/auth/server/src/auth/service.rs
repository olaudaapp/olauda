use super::access;
use crate::{
    auth::{
        dto::*,
        email_change,
        email_code::{self, Issuance},
        email_verification::{self, Redemption, SignUp},
        password_attempts, security_notice,
        sign_in_methods::{self, SignInMethod},
        token::{TokenService, *},
    },
    common::{
        account::{EmailCode, SecondFactorProof},
        client::ClientInfo,
        email::{EmailService, SecurityNotice},
        extractors::MfaPending,
        jwt::JwtService,
        locale::Locale,
        password::{hash_password, validate_password_strength, verify_password},
    },
    config::{
        LAST_SIGN_IN_COOKIE, LAST_SIGN_IN_TTL, MFA_PENDING_COOKIE, MFA_PENDING_TTL,
        PASSWORD_RESET_TTL,
    },
    error::{AppError, AppResult, AuthFailure},
    mfa::{
        recovery_codes::RecoveryCodeHasher,
        second_factor::{self, CodeCheck, SecondFactorKeys, Verified},
    },
    oidc::browser_session::{self, AuthMethod},
    reauth::service::confirm_password,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{DateTime, Utc};
use serde_json::json;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

const DUMMY_PASSWORD_HASH: &str = "$argon2id$v=19$m=19456,t=2,p=1$ptEx1UyXW3Vbni4hpQoKFA$CEEsGfXo9ruOgOAeAN4ZGpLiQK8gS+st5w9rVUimJlA";

struct PasswordlessAccount {
    email: String,
    locale: Locale,
}

/// Which second factor completed a sign-in, as the security log records it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecondFactorKind {
    AuthenticatorApp,
    RecoveryCode,
    Passkey,
}

impl SecondFactorKind {
    const fn auth_method(self) -> AuthMethod {
        match self {
            Self::AuthenticatorApp | Self::RecoveryCode => AuthMethod::OneTimePassword,
            Self::Passkey => AuthMethod::Passkey,
        }
    }

    pub(crate) const fn as_str(self) -> &'static str {
        match self {
            Self::AuthenticatorApp => "authenticator_app",
            Self::RecoveryCode => "recovery_code",
            Self::Passkey => "passkey",
        }
    }
}

pub struct AuthService {
    db: PgPool,
    tokens: TokenService,
    email: EmailService,
    jwt: JwtService,
    enc: crate::common::encryption::EncryptionService,
    recovery_codes: RecoveryCodeHasher,
}

impl AuthService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            tokens: TokenService::from_state(state),
            email: state.email.clone(),
            jwt: state.jwt.clone(),
            enc: state.encryption.clone(),
            recovery_codes: state.recovery_codes.clone(),
        }
    }

    async fn equalize_login_timing(&self, password: String) {
        let _ = verify_password(password, DUMMY_PASSWORD_HASH.to_string()).await;
    }

    /// No account has the address. Whoever signed up with it and entered the
    /// same password is told to confirm it first; anyone else learns nothing.
    /// Only the latest sign-up is checked, so this costs one hash like any
    /// other failed sign-in.
    async fn reject_unknown_sign_in(&self, email: &str, password: String) -> AppError {
        let pending = match email_verification::latest_password_hash(&self.db, email).await {
            Ok(pending) => pending,
            Err(e) => return e,
        };

        let Some(hash) = pending else {
            self.equalize_login_timing(password).await;
            return AuthFailure::InvalidCredentials.into();
        };

        match verify_password(password, hash).await {
            Ok(true) => AuthFailure::EmailNotVerified.into(),
            Ok(false) => AuthFailure::InvalidCredentials.into(),
            Err(e) => e,
        }
    }

    pub async fn login(
        &self,
        jar: CookieJar,
        dto: LoginDto,
        client: &ClientInfo,
    ) -> AppResult<LoginResult> {
        let email = dto.email.to_lowercase();

        let user = sqlx::query!(
            r#"
            SELECT id, email, password_hash,
                   mfa_enabled AND mfa_secret IS NOT NULL AS "mfa_required!"
            FROM accounts WHERE email = $1
            "#,
            email
        )
        .fetch_optional(&self.db)
        .await?;

        let Some(user) = user else {
            let rejection = self.reject_unknown_sign_in(&email, dto.password).await;
            // The attempted address is left out: it is often a mistyped one
            // of someone else, and the address the attempts come from is what
            // reveals credential stuffing.
            SecurityEvent::new(SecurityEventKind::SignInFailed)
                .client(client)
                .metadata(json!({ "reason": "unknown_account" }))
                .record(&self.db)
                .await?;
            return Err(rejection);
        };

        let Some(hash) = user.password_hash else {
            self.equalize_login_timing(dto.password).await;
            SecurityEvent::new(SecurityEventKind::SignInFailed)
                .user(user.id)
                .client(client)
                .metadata(json!({ "reason": "no_password" }))
                .record(&self.db)
                .await?;
            return Err(AuthFailure::InvalidCredentials.into());
        };

        let attempt = password_attempts::reserve(&self.db, user.id).await?;

        if !verify_password(dto.password, hash).await? {
            return Err(attempt.reject(&self.db, client).await);
        }
        attempt.accept(&self.db).await?;

        self.complete_sign_in(
            jar,
            user.id,
            &user.email,
            user.mfa_required,
            SignInMethod::Password,
            client,
        )
        .await
    }

    /// The one gate every sign-in passes once its first factor (password or
    /// Google) is verified, so no entry point can skip the ban check or the
    /// second factor.
    pub async fn complete_sign_in(
        &self,
        jar: CookieJar,
        user_id: Uuid,
        email: &str,
        mfa_required: bool,
        method: SignInMethod,
        client: &ClientInfo,
    ) -> AppResult<LoginResult> {
        self.refuse_suspended(user_id, ("method", method.as_str()), client)
            .await?;

        if mfa_required {
            let mfa_token = self
                .jwt
                .sign_mfa_pending(user_id, email, method, MFA_PENDING_TTL)
                .map_err(|e| AppError::internal(e.to_string()))?;

            return Ok(LoginResult::MfaRequired(
                jar.add(mfa_pending_cookie(mfa_token)),
            ));
        }

        self.start_session(jar, user_id, method, client)
            .await
            .map(LoginResult::Success)
    }

    /// Fails, and logs the attempt, when the account is suspended. Checked
    /// again once the second factor is in: a ban can arrive while the sign-in
    /// waits for it.
    async fn refuse_suspended(
        &self,
        user_id: Uuid,
        (attempt_key, attempt_value): (&str, &str),
        client: &ClientInfo,
    ) -> AppResult<()> {
        let suspended =
            sqlx::query_scalar!(r#"SELECT suspended FROM accounts WHERE id = $1"#, user_id)
                .fetch_one(&self.db)
                .await?;

        if !suspended {
            return Ok(());
        }

        let mut metadata = serde_json::Map::new();
        metadata.insert("reason".into(), "banned".into());
        metadata.insert(attempt_key.into(), attempt_value.into());
        SecurityEvent::new(SecurityEventKind::SignInFailed)
            .user(user_id)
            .client(client)
            .metadata(metadata.into())
            .record(&self.db)
            .await?;
        Err(AuthFailure::AccountSuspended.into())
    }

    /// Signs in an account that owes no second factor.
    async fn start_session(
        &self,
        jar: CookieJar,
        user_id: Uuid,
        method: SignInMethod,
        client: &ClientInfo,
    ) -> AppResult<CookieJar> {
        self.open_session(
            jar,
            user_id,
            method,
            &[method.auth_method()],
            json!({ "method": method.as_str() }),
            client,
        )
        .await
    }

    /// Records the sign-in and starts the browser's session in one
    /// transaction, so a session never exists without its entry in the
    /// security log. The browser remembers `method`, the first factor.
    async fn open_session(
        &self,
        jar: CookieJar,
        user_id: Uuid,
        method: SignInMethod,
        methods: &[AuthMethod],
        sign_in: serde_json::Value,
        client: &ClientInfo,
    ) -> AppResult<CookieJar> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE accounts SET last_login_at = now() WHERE id = $1"#,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"DELETE FROM mfa_pending_secrets WHERE user_id = $1"#,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        let jar = browser_session::start(&mut *tx, jar, user_id, methods).await?;

        SecurityEvent::new(SecurityEventKind::SignIn)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(sign_in)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        Ok(jar.add(last_sign_in_cookie(method)))
    }

    /// Finishes a sign-in with the second factor. Returns how many recovery
    /// codes are left when one was used, so the client can warn early.
    pub async fn verify_mfa(
        &self,
        jar: CookieJar,
        proof: &SecondFactorProof,
        pending: &MfaPending,
        client: &ClientInfo,
    ) -> AppResult<(CookieJar, Option<usize>)> {
        let user_id = pending.user_id;
        let check =
            second_factor::check(&self.db, self.second_factor_keys(), user_id, proof, client)
                .await?;
        let CodeCheck::Accepted(verified) = check else {
            return Err(AuthFailure::InvalidSecondFactor.into());
        };

        let kind = match verified {
            Verified::AuthenticatorApp => SecondFactorKind::AuthenticatorApp,
            Verified::RecoveryCode { .. } => SecondFactorKind::RecoveryCode,
        };
        let jar = self
            .finish_two_factor_sign_in(jar, pending, kind, client)
            .await?;

        let recovery_codes_left = match verified {
            Verified::AuthenticatorApp => None,
            Verified::RecoveryCode { remaining } => Some(remaining),
        };
        if let Some(event) = verified.security_notice() {
            security_notice::notify(&self.db, &self.email, user_id, event);
        }

        Ok((jar, recovery_codes_left))
    }

    /// Issues the session for a sign-in whose second factor, of any kind, has
    /// just been verified, and drops the pending challenge.
    pub async fn finish_two_factor_sign_in(
        &self,
        jar: CookieJar,
        pending: &MfaPending,
        kind: SecondFactorKind,
        client: &ClientInfo,
    ) -> AppResult<CookieJar> {
        self.refuse_suspended(pending.user_id, ("secondFactor", kind.as_str()), client)
            .await?;

        let jar = self
            .open_session(
                jar,
                pending.user_id,
                pending.method,
                &[kind.auth_method(), AuthMethod::MultiFactor],
                json!({ "secondFactor": kind.as_str() }),
                client,
            )
            .await?;

        Ok(jar.add(clear_mfa_pending_cookie()))
    }

    fn second_factor_keys(&self) -> SecondFactorKeys<'_> {
        SecondFactorKeys {
            encryption: &self.enc,
            recovery_codes: &self.recovery_codes,
        }
    }

    /// Stores the sign-up and mails its confirmation code. The account is
    /// only created once the code is entered with this password (see
    /// [`email_verification`]), so signing up again, by anyone, leaves every
    /// earlier sign-up for the address as it was.
    pub async fn register(&self, dto: RegisterDto) -> AppResult<()> {
        access::ensure_registration_open(&self.db).await?;
        validate_password_strength(&dto.password).map_err(|e| AppError::BadRequest(e.into()))?;

        let email = dto.email.to_lowercase();
        let locale = dto.preferences.language;
        let sign_up = SignUp {
            password_hash: hash_password(dto.password).await?,
            preferences: json!(dto.preferences),
        };

        let mut tx = self.db.begin().await?;
        email_code::lock_address(&mut tx, &email).await?;

        let registered = sqlx::query_scalar!(
            r#"SELECT EXISTS (SELECT 1 FROM accounts WHERE email = $1) AS "registered!""#,
            email
        )
        .fetch_one(&mut *tx)
        .await?;

        if registered {
            return Err(AuthFailure::EmailAlreadyRegistered.into());
        }

        let code = match email_verification::issue(&mut tx, &email, &sign_up).await? {
            Issuance::Issued(code) => code,
            Issuance::Throttled { retry_after } => {
                return Err(AppError::EmailCodeThrottled { retry_after });
            }
        };

        tx.commit().await?;

        // The sign-up is stored either way; the user can have the code resent.
        if let Err(e) = self
            .email
            .send_verification_email(&email, locale, &code)
            .await
        {
            tracing::warn!("Confirmation email not sent: {e}");
        }

        Ok(())
    }

    /// Mails a new code for the latest sign-up of the address. The answer is
    /// the same whether or not one was sent, so it reveals nothing about it.
    pub async fn resend_verification(&self, email: &str) -> AppResult<()> {
        access::ensure_registration_open(&self.db).await?;
        let email = email.to_lowercase();

        let mut tx = self.db.begin().await?;
        email_code::lock_address(&mut tx, &email).await?;

        if let Some(resent) = email_verification::reissue_latest(&mut tx, &email).await? {
            tx.commit().await?;
            let locale = Locale::from_stored(resent.language.as_deref());
            if let Err(e) = self
                .email
                .send_verification_email(&email, locale, &resent.code)
                .await
            {
                tracing::warn!("Confirmation email not resent: {e}");
            }
        }

        Ok(())
    }

    /// Deletes the account and everything that signs in to it. The API has
    /// already checked that the account may go and calls this before it
    /// deletes the user's data, so the user can no longer sign in once their
    /// data is gone.
    pub async fn delete_account(&self, user_id: Uuid, client: &ClientInfo) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        self.tokens
            .revoke_all_for_user(&mut tx, user_id, ACCOUNT_DELETED, None)
            .await?;

        let deleted = sqlx::query!(r#"DELETE FROM accounts WHERE id = $1"#, user_id)
            .execute(&mut *tx)
            .await?
            .rows_affected();

        if deleted > 0 {
            SecurityEvent::new(SecurityEventKind::AccountDeleted)
                .user(user_id)
                .actor(user_id)
                .client(client)
                .record(&mut *tx)
                .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    /// Creates the account of a sign-up from its code and the password it
    /// chose, and signs the new account in. Paused sign-ups hold back codes
    /// mailed before the pause as well; those still unexpired work once it
    /// ends.
    pub async fn confirm_sign_up(
        &self,
        jar: CookieJar,
        email: &str,
        code: &EmailCode,
        password: String,
        client: &ClientInfo,
    ) -> AppResult<CookieJar> {
        access::ensure_registration_open(&self.db).await?;
        let email = email.to_lowercase();
        let invalid_code = || AppError::bad_request("Invalid or expired code.");

        let pending = match email_verification::redeem(&self.db, &email, code).await? {
            Redemption::Redeemed(pending) => pending,
            Redemption::Refused => return Err(invalid_code()),
            Redemption::Exhausted => return Err(AuthFailure::EmailCodeExhausted.into()),
        };

        if !verify_password(password, pending.sign_up.password_hash.clone()).await? {
            return Err(AuthFailure::IncorrectPassword.into());
        }

        let mut tx = self.db.begin().await?;
        email_code::lock_address(&mut tx, &email).await?;

        if !email_verification::settle(&mut tx, &email, pending.id).await? {
            return Err(invalid_code());
        }

        let language = Locale::from_stored(
            pending
                .sign_up
                .preferences
                .get("language")
                .and_then(serde_json::Value::as_str),
        );
        let user_id = sqlx::query_scalar!(
            r#"INSERT INTO accounts (email, password_hash, language, sign_up_preferences)
               VALUES ($1, $2, $3, $4)
               RETURNING id"#,
            email,
            pending.sign_up.password_hash,
            language.as_str(),
            pending.sign_up.preferences,
        )
        .fetch_one(&mut *tx)
        .await
        // A Google sign-up for the address may have come first.
        .map_err(|e| match e.as_database_error() {
            Some(db) if db.is_unique_violation() => {
                AppError::from(AuthFailure::EmailAlreadyRegistered)
            }
            _ => AppError::Database(e),
        })?;

        SecurityEvent::new(SecurityEventKind::AccountCreated)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .metadata(json!({ "method": SignInMethod::Password.as_str() }))
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        // A new account has no second factor and cannot have been banned yet.
        self.start_session(jar, user_id, SignInMethod::Password, client)
            .await
    }

    /// Mails the code that confirms `email` as the account's new address. An
    /// address that already has an account gets a note saying so instead: the
    /// answer, the limits and the wrong codes stay the same, so nobody learns
    /// who has an account.
    pub async fn request_email_change(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        email: &str,
    ) -> AppResult<()> {
        let email = email.to_lowercase();

        let account = sqlx::query!(
            r#"SELECT email, language FROM accounts WHERE id = $1"#,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or(AppError::TokenExpired)?;

        if account.email == email {
            return Err(AuthFailure::EmailUnchanged.into());
        }

        let code = match email_change::issue(&self.db, user_id, session_id, &email).await? {
            Issuance::Issued(code) => code,
            Issuance::Throttled { retry_after } => {
                return Err(AppError::EmailCodeThrottled { retry_after });
            }
        };

        let owner_language =
            sqlx::query_scalar!(r#"SELECT language FROM accounts WHERE email = $1"#, email)
                .fetch_optional(&self.db)
                .await?;

        match owner_language {
            Some(language) => {
                self.email
                    .send_email_in_use(&email, Locale::from_stored(Some(&language)))
                    .await?
            }
            None => {
                let locale = Locale::from_stored(Some(&account.language));
                self.email
                    .send_email_change_email(&email, locale, &code)
                    .await?
            }
        }

        Ok(())
    }

    /// Gives the account the address its code was mailed to. Whoever reads
    /// the old address can no longer reset the password, so its reset codes
    /// and tokens end, and it is told about the change.
    pub async fn change_email(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        email: &str,
        code: &EmailCode,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let email = email.to_lowercase();
        email_change::redeem(&self.db, user_id, session_id, &email, code).await?;

        let mut tx = self.db.begin().await?;

        let former = sqlx::query!(
            r#"SELECT email, language FROM accounts WHERE id = $1 FOR UPDATE"#,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(AppError::TokenExpired)?;

        sqlx::query!(
            r#"UPDATE accounts SET email = $2, email_changed_at = now() WHERE id = $1"#,
            user_id,
            email
        )
        .execute(&mut *tx)
        .await
        // Another account may have taken the address since the code was sent.
        .map_err(|e| match e.as_database_error() {
            Some(db) if db.is_unique_violation() => {
                AppError::from(AuthFailure::EmailAlreadyRegistered)
            }
            _ => AppError::Database(e),
        })?;

        sqlx::query!(
            r#"UPDATE password_resets SET used = true WHERE email = $1 AND used = false"#,
            former.email
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::EmailChanged)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        security_notice::notify_former_address(
            &self.email,
            user_id,
            former.email,
            Locale::from_stored(Some(&former.language)),
            SecurityNotice::EmailChanged,
        );

        Ok(())
    }

    pub async fn forgot_password(&self, email: &str, client: &ClientInfo) -> AppResult<()> {
        let email = email.to_lowercase();

        let user = sqlx::query!(
            r#"SELECT id, language FROM accounts WHERE email = $1"#,
            email
        )
        .fetch_optional(&self.db)
        .await?;

        // A throttled address gets the same answer as any other: a different
        // one would reveal that it has an account.
        if let Some(user) = user {
            let issuance = email_code::issue(&self.db, &email).await?;

            SecurityEvent::new(SecurityEventKind::PasswordResetRequested)
                .user(user.id)
                .client(client)
                .metadata(json!({ "codeSent": matches!(issuance, Issuance::Issued(_)) }))
                .record(&self.db)
                .await?;

            if let Issuance::Issued(code) = issuance {
                let locale = Locale::from_stored(Some(&user.language));
                let _ = self
                    .email
                    .send_password_reset_email(&email, locale, &code)
                    .await;
            }
        }

        Ok(())
    }

    pub async fn verify_reset_token(&self, email: &str, code: &EmailCode) -> AppResult<String> {
        let email = email.to_lowercase();

        email_code::redeem(&self.db, &email, code).await?;

        let account = sqlx::query!(
            r#"SELECT password_hash, email_changed_at FROM accounts WHERE email = $1"#,
            email
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::BadRequest("Invalid code.".into()))?;

        let reset_token = self
            .jwt
            .sign_password_reset(
                &email,
                password_fingerprint(account.password_hash.as_deref(), account.email_changed_at),
                PASSWORD_RESET_TTL,
            )
            .map_err(|e| AppError::internal(e.to_string()))?;

        Ok(reset_token)
    }

    pub async fn request_password_setup_code(&self, user_id: Uuid) -> AppResult<()> {
        let account = self.passwordless_account(user_id).await?;

        let code = match email_code::issue(&self.db, &account.email).await? {
            Issuance::Issued(code) => code,
            Issuance::Throttled { retry_after } => {
                return Err(AppError::EmailCodeThrottled { retry_after });
            }
        };

        self.email
            .send_password_setup_email(&account.email, account.locale, &code)
            .await?;

        Ok(())
    }

    /// Unlike a reset this leaves MFA untouched and signs the caller straight
    /// back in: they are already authenticated, and the email code proves
    /// the same as a reset would.
    pub async fn set_initial_password(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        code: &EmailCode,
        new_password: String,
        client: &ClientInfo,
    ) -> AppResult<()> {
        validate_password_strength(&new_password).map_err(|e| AppError::BadRequest(e.into()))?;

        let email = self.passwordless_account(user_id).await?.email;

        email_code::redeem(&self.db, &email, code).await?;

        let hash = hash_password(new_password).await?;

        let mut tx = self.db.begin().await?;

        // The IS NULL guard keeps a concurrent request from overwriting a
        // password that was set in the meantime.
        let updated = sqlx::query!(
            r#"UPDATE accounts
               SET password_hash = $1, password_failed_attempts = 0, password_locked_until = NULL
               WHERE id = $2 AND password_hash IS NULL"#,
            hash,
            user_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if updated == 0 {
            return Err(AppError::bad_request(
                "Your account already has a password.",
            ));
        }

        self.end_other_sessions(&mut tx, user_id, session_id)
            .await?;

        SecurityEvent::new(SecurityEventKind::PasswordSet)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        security_notice::notify(&self.db, &self.email, user_id, SecurityNotice::PasswordSet);

        Ok(())
    }

    async fn passwordless_account(&self, user_id: Uuid) -> AppResult<PasswordlessAccount> {
        let user = sqlx::query!(
            r#"SELECT email, password_hash IS NOT NULL AS "has_password!", language
               FROM accounts WHERE id = $1"#,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("User not found."))?;

        if user.has_password {
            return Err(AppError::bad_request(
                "Your account already has a password.",
            ));
        }

        Ok(PasswordlessAccount {
            email: user.email,
            locale: Locale::from_stored(Some(&user.language)),
        })
    }

    /// Sets a new password with a token from [`Self::verify_reset_token`].
    ///
    /// A reset proves control of the mailbox and nothing more, so it replaces
    /// only the password: two-factor authentication and passkeys stay, and an
    /// account with a second factor still needs it to sign in afterwards.
    /// Every session ends.
    pub async fn reset_password(
        &self,
        reset_token: &str,
        password: &str,
        client: &ClientInfo,
    ) -> AppResult<()> {
        validate_password_strength(password).map_err(|e| AppError::BadRequest(e.into()))?;

        let claims = self.jwt.verify_password_reset(reset_token)?;
        let invalid_token = || AppError::BadRequest("Invalid or expired reset token.".into());

        if claims.purpose != "password_reset" {
            return Err(invalid_token());
        }

        let email = claims.email.to_lowercase();

        let user = sqlx::query!(
            r#"SELECT id, password_hash, email_changed_at FROM accounts WHERE email = $1"#,
            email
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(invalid_token)?;

        let fingerprint =
            password_fingerprint(user.password_hash.as_deref(), user.email_changed_at);
        if fingerprint != claims.password_fingerprint {
            return Err(invalid_token());
        }

        let hash = hash_password(password.to_string()).await?;

        // Compared with the password the token was issued for, so of two
        // concurrent resets with one token only the first succeeds. A reset
        // proves the mailbox, so it also lifts a lock that guesses at the old
        // password started.
        let mut tx = self.db.begin().await?;

        let updated = sqlx::query!(
            r#"UPDATE accounts
               SET password_hash = $1, password_failed_attempts = 0, password_locked_until = NULL
               WHERE id = $2 AND password_hash IS NOT DISTINCT FROM $3"#,
            hash,
            user.id,
            user.password_hash
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if updated == 0 {
            return Err(invalid_token());
        }

        self.tokens
            .revoke_all_for_user(&mut tx, user.id, PASSWORD_CHANGE, None)
            .await?;
        browser_session::end_all_for_user(&mut *tx, user.id).await?;

        // The emailed code proved control of the mailbox, which is as much
        // as a reset ever proves about who acted.
        SecurityEvent::new(SecurityEventKind::PasswordReset)
            .user(user.id)
            .actor(user.id)
            .client(client)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        security_notice::notify(
            &self.db,
            &self.email,
            user.id,
            SecurityNotice::PasswordReset,
        );

        Ok(())
    }

    /// Leaves the account to its passkeys and Google. Every other session
    /// ends, as after any password change.
    pub async fn remove_password(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let methods = sign_in_methods::lock(&mut tx, user_id).await?;
        if !methods.password {
            return Err(AppError::bad_request("Your account has no password."));
        }
        sign_in_methods::ensure_one_left_without(&methods, SignInMethod::Password)?;

        sqlx::query!(
            r#"UPDATE accounts
               SET password_hash = NULL, reauth_failed_attempts = 0, reauth_locked_until = NULL,
                   password_failed_attempts = 0, password_locked_until = NULL
               WHERE id = $1"#,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::PasswordRemoved)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        self.end_other_sessions(&mut tx, user_id, session_id)
            .await?;
        tx.commit().await?;

        security_notice::notify(
            &self.db,
            &self.email,
            user_id,
            SecurityNotice::PasswordRemoved,
        );

        Ok(())
    }

    /// The current password is checked like a confirmation of the signed-in
    /// user, under its per-account limit: the session alone must not allow
    /// guessing it.
    pub async fn change_password(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        current_password: String,
        new_password: String,
        client: &ClientInfo,
    ) -> AppResult<()> {
        validate_password_strength(&new_password).map_err(|e| AppError::BadRequest(e.into()))?;

        let user = sqlx::query!(
            r#"SELECT password_hash IS NOT NULL AS "has_password!" FROM accounts WHERE id = $1"#,
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or(AppError::TokenExpired)?;

        if !user.has_password {
            return Err(AppError::bad_request("Your account has no password yet."));
        }

        confirm_password(&self.db, user_id, current_password, client).await?;

        let hash = hash_password(new_password).await?;

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE accounts
               SET password_hash = $1, password_failed_attempts = 0, password_locked_until = NULL
               WHERE id = $2"#,
            hash,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        self.end_other_sessions(&mut tx, user_id, session_id)
            .await?;

        SecurityEvent::new(SecurityEventKind::PasswordChanged)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        tx.commit().await?;

        security_notice::notify(
            &self.db,
            &self.email,
            user_id,
            SecurityNotice::PasswordChanged,
        );

        Ok(())
    }

    /// After a change of how the account signs in, only the session that made
    /// it stays: every other one, and every browser signed in here, may be in
    /// the hands of whoever knew the old way in.
    async fn end_other_sessions(
        &self,
        conn: &mut sqlx::PgConnection,
        user_id: Uuid,
        session_id: Uuid,
    ) -> AppResult<()> {
        self.tokens
            .revoke_all_for_user(conn, user_id, PASSWORD_CHANGE, Some(session_id))
            .await?;
        browser_session::end_all_for_user(&mut *conn, user_id).await
    }

    /// Ends every session of the user but `session_id`.
    pub async fn sign_out_others(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        self.tokens
            .revoke_all_for_user(&mut tx, user_id, LOGOUT_ALL, Some(session_id))
            .await?;
        browser_session::end_all_for_user(&mut *tx, user_id).await?;

        record_sign_out(&mut tx, user_id, json!({ "scope": "others" }), client).await?;

        tx.commit().await?;
        Ok(())
    }

    /// Ends one session from the user's session list. `false` when no live
    /// session of theirs has that id.
    pub async fn end_session(
        &self,
        user_id: Uuid,
        session_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<bool> {
        let mut tx = self.db.begin().await?;

        let ended = self
            .tokens
            .revoke_own_session(&mut tx, user_id, session_id, SESSION_REVOKED)
            .await?;

        if ended {
            record_sign_out(
                &mut tx,
                user_id,
                json!({ "scope": "one", "sessionId": session_id }),
                client,
            )
            .await?;
        }

        tx.commit().await?;
        Ok(ended)
    }
}

/// Logs a sign-out, after the sessions it ended were revoked on the same
/// connection.
async fn record_sign_out(
    conn: &mut sqlx::PgConnection,
    user_id: Uuid,
    metadata: serde_json::Value,
    client: &ClientInfo,
) -> AppResult<()> {
    SecurityEvent::new(SecurityEventKind::SignOut)
        .user(user_id)
        .actor(user_id)
        .client(client)
        .metadata(metadata)
        .record(&mut *conn)
        .await?;

    Ok(())
}

pub enum LoginResult {
    Success(CookieJar),
    MfaRequired(CookieJar),
}

impl LoginResult {
    /// The cookies to set and what the client learns about the sign-in.
    pub fn into_parts(self) -> (CookieJar, SignInResultDto) {
        match self {
            Self::Success(jar) => (
                jar,
                SignInResultDto {
                    requires_mfa: false,
                },
            ),
            Self::MfaRequired(jar) => (jar, SignInResultDto { requires_mfa: true }),
        }
    }
}

/// Tells the next visitor of the sign-in page how this browser last signed in.
/// The page reads it itself, so it is not `HttpOnly`; it names no one. Set by
/// the server because Safari drops what scripts store after seven days.
fn last_sign_in_cookie(method: SignInMethod) -> Cookie<'static> {
    let mut c = Cookie::new(LAST_SIGN_IN_COOKIE, method.as_str());
    c.set_secure(true);
    c.set_path("/");
    c.set_same_site(SameSite::Lax);
    c.set_max_age(cookie::time::Duration::seconds(
        LAST_SIGN_IN_TTL.as_secs() as i64
    ));
    c
}

fn mfa_pending_cookie(token: String) -> Cookie<'static> {
    let mut c = Cookie::new(MFA_PENDING_COOKIE, token);
    c.set_http_only(true);
    c.set_secure(true);
    c.set_path("/");
    c.set_same_site(SameSite::Strict);
    c.set_max_age(cookie::time::Duration::seconds(
        MFA_PENDING_TTL.as_secs() as i64
    ));
    c
}

pub fn clear_mfa_pending_cookie() -> Cookie<'static> {
    let mut c = mfa_pending_cookie(String::new());
    c.make_removal();
    c
}

/// Identifies the password a reset token replaces without exposing it: once
/// the password or the account's address changes, the fingerprint and with it
/// the token stop matching.
fn password_fingerprint(
    password_hash: Option<&str>,
    email_changed_at: Option<DateTime<Utc>>,
) -> String {
    let changed_at = email_changed_at.map(|at| at.timestamp_micros().to_be_bytes());
    hex::encode(
        Sha256::new()
            .chain_update(b"password-reset\0")
            .chain_update(password_hash.unwrap_or_default())
            .chain_update(
                changed_at
                    .as_ref()
                    .map_or(&[][..], |bytes| bytes.as_slice()),
            )
            .finalize(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sign_in_page_can_read_how_the_browser_last_signed_in() {
        let cookie = last_sign_in_cookie(SignInMethod::Google);

        assert_eq!(cookie.value(), "google");
        assert_ne!(cookie.http_only(), Some(true));
        assert_eq!(cookie.secure(), Some(true));
        assert_eq!(cookie.path(), Some("/"));
    }

    #[test]
    fn the_fingerprint_changes_with_the_password() {
        let first = password_fingerprint(Some("$argon2id$first"), None);

        assert_eq!(first, password_fingerprint(Some("$argon2id$first"), None));
        assert_ne!(first, password_fingerprint(Some("$argon2id$second"), None));
        assert_ne!(first, password_fingerprint(None, None));
    }

    #[test]
    fn the_fingerprint_changes_with_the_address() {
        let changed =
            |at| password_fingerprint(Some("$argon2id$first"), DateTime::from_timestamp(at, 0));

        assert_ne!(
            password_fingerprint(Some("$argon2id$first"), None),
            changed(1)
        );
        assert_ne!(changed(1), changed(2));
    }
}
