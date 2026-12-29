//! The codes that prove control of the new address of an email change. They
//! follow the rules of [`email_code`](super::email_code): few guesses per
//! code, and only as many mails per address, and per account, as
//! [`MAIL_LIMITS`] allow.

use super::email_code::{EmailCode, Issuance, MAX_ATTEMPTS_PER_CODE, lock_address};
use crate::{
    common::send_limit::{MAIL_LIMITS, longest_window, retry_after},
    config::{PASSWORD_RESET_CODE_TTL, chrono_ttl},
    error::{AppError, AppResult, AuthFailure},
};
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

/// Issues a code for changing the account's address to `email`, replacing the
/// previous one, unless the account or the address is at its limit.
pub async fn issue(
    db: &PgPool,
    user_id: Uuid,
    session_id: Uuid,
    email: &str,
) -> AppResult<Issuance> {
    let mut tx = db.begin().await?;

    sqlx::query!(
        r#"SELECT id FROM accounts WHERE id = $1 FOR UPDATE"#,
        user_id
    )
    .fetch_optional(&mut *tx)
    .await?;
    lock_address(&mut tx, email).await?;

    let now = Utc::now();
    let since = now - longest_window(&MAIL_LIMITS);
    let by_account = sqlx::query_scalar!(
        r#"SELECT created_at FROM email_changes
           WHERE user_id = $1 AND created_at > $2
           ORDER BY created_at DESC"#,
        user_id,
        since
    )
    .fetch_all(&mut *tx)
    .await?;
    let by_address = sqlx::query_scalar!(
        r#"SELECT created_at FROM email_changes
           WHERE email = $1 AND created_at > $2
           ORDER BY created_at DESC"#,
        email,
        since
    )
    .fetch_all(&mut *tx)
    .await?;

    let wait = retry_after(&MAIL_LIMITS, &by_account, now).max(retry_after(
        &MAIL_LIMITS,
        &by_address,
        now,
    ));
    if let Some(retry_after) = wait {
        tx.rollback().await?;
        return Ok(Issuance::Throttled { retry_after });
    }

    sqlx::query!(
        r#"UPDATE email_changes SET used = true WHERE user_id = $1 AND used = false"#,
        user_id
    )
    .execute(&mut *tx)
    .await?;

    let code = EmailCode::generate();
    sqlx::query!(
        r#"INSERT INTO email_changes (user_id, family_id, email, code, expires_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)"#,
        user_id,
        session_id,
        email,
        code.as_str(),
        now + chrono_ttl(PASSWORD_RESET_CODE_TTL),
        now
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Issuance::Issued(code))
}

/// Checks `code` against the latest code for `email` that the session asked
/// for and uses it up on a match.
pub async fn redeem(
    db: &PgPool,
    user_id: Uuid,
    session_id: Uuid,
    email: &str,
    code: &EmailCode,
) -> AppResult<()> {
    let mut tx = db.begin().await?;

    let change = sqlx::query!(
        r#"
        UPDATE email_changes SET attempts = attempts + 1
        WHERE id = (
            SELECT id FROM email_changes
            WHERE user_id = $1 AND family_id = $2 AND email = $3 AND used = false
            ORDER BY created_at DESC LIMIT 1
        )
        RETURNING id, code, expires_at, attempts
        "#,
        user_id,
        session_id,
        email
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::bad_request("Invalid code."))?;

    let exhausted = change.attempts > MAX_ATTEMPTS_PER_CODE;
    let outcome = if exhausted {
        Err(AuthFailure::EmailCodeExhausted.into())
    } else if change.expires_at < Utc::now() {
        Err(AppError::bad_request("Code has expired."))
    } else if !code.matches(&change.code) {
        Err(AppError::bad_request("Invalid code."))
    } else {
        Ok(())
    };

    if exhausted || outcome.is_ok() {
        sqlx::query!(
            r#"UPDATE email_changes SET used = true WHERE id = $1"#,
            change.id
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    outcome
}
