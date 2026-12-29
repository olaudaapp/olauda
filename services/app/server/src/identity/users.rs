//! The API's side of an account: the `users` row under the id the
//! authorization server gave it, created the first time a valid token names
//! it, and checked on every request.

use super::client::AuthServerClient;
use crate::{
    common::{extractors::AuthUser, name_generator::generate_user_name, role::Role},
    error::{AppError, AppResult},
    identity::service_api::AccountProfileDto,
    realtime::event::{AccountTopic, AdminTopic, Notice, publish},
};
use chrono::{DateTime, Utc};
use reqwest::{Method, StatusCode};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

/// Where the account a valid token names stands here.
struct AccountStanding {
    known: bool,
    banned: bool,
    deleted: bool,
    shutdown_applies: bool,
    email: Option<String>,
    last_login_at: Option<DateTime<Utc>>,
}

/// Lets the token's user in, or says why not. One round trip in the common
/// case: the user is known, and nothing about them changed.
pub async fn admit(db: &PgPool, auth_server: &AuthServerClient, user: &AuthUser) -> AppResult<()> {
    let standing = sqlx::query_as!(
        AccountStanding,
        r#"SELECT u.id IS NOT NULL AS "known!",
                  EXISTS (SELECT 1 FROM banned_users WHERE user_id = $1) AS "banned!",
                  EXISTS (SELECT 1 FROM deleted_accounts WHERE user_id = $1) AS "deleted!",
                  ac.shutdown AND NOT EXISTS (
                      SELECT 1 FROM user_roles
                      WHERE user_id = $1 AND tenant_id IS NULL AND role_id = $2
                  ) AS "shutdown_applies!",
                  u.email AS "email?",
                  u.last_login_at
           FROM access_controls ac
           LEFT JOIN users u ON u.id = $1"#,
        user.user_id,
        Role::Superadmin.db_id_i32()
    )
    .fetch_one(db)
    .await?;

    // A 401 sends the client to refresh, which the ended session fails, so a
    // banned or deleted user is signed out on their next request.
    if standing.deleted || standing.banned {
        return Err(AppError::TokenExpired);
    }

    if !standing.known {
        create(db, auth_server, user).await?;
    } else {
        // A token outlives a change of address by minutes, so its address
        // only says that the copy may be old, never what it should be.
        if standing.email.as_deref() != Some(user.email.as_str())
            && let Err(e) = refresh_email(db, auth_server, user.user_id).await
        {
            tracing::warn!("Address not refreshed: {e}");
        }
        if standing
            .last_login_at
            .is_none_or(|last| last < user.authenticated_at)
        {
            remember_sign_in(db, user).await?;
        }
    }

    if standing.shutdown_applies {
        return Err(AppError::Shutdown);
    }
    Ok(())
}

/// The first request of an account the API has not seen: the user is
/// created with what they chose at sign-up, and a generated name they can
/// change in their settings.
async fn create(db: &PgPool, auth_server: &AuthServerClient, user: &AuthUser) -> AppResult<()> {
    let profile = account_profile(auth_server, user.user_id).await?;

    let preferences = json!({
        "theme": profile.sign_up_preferences.theme.unwrap_or_default(),
        "language": profile.sign_up_preferences.language.unwrap_or_default(),
    });

    let mut tx = db.begin().await?;
    let created = sqlx::query!(
        r#"INSERT INTO users (id, email, name, preferences, created_at, last_login_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING"#,
        user.user_id,
        profile.email,
        generate_user_name(user.user_id),
        preferences,
        profile.created_at,
        user.authenticated_at,
    )
    .execute(&mut *tx)
    .await?
    .rows_affected()
        == 1;

    if created {
        publish(&mut *tx, [Notice::admin(AdminTopic::Users)]).await?;
    }
    tx.commit().await?;
    Ok(())
}

/// Gives the accounts from before names were stored the one they have been
/// shown with all along. Runs before the first request, since every read
/// counts on a name.
pub async fn name_unnamed(db: &PgPool) -> sqlx::Result<()> {
    let user_ids = sqlx::query_scalar!(r#"SELECT id FROM users WHERE name IS NULL"#)
        .fetch_all(db)
        .await?;
    if user_ids.is_empty() {
        return Ok(());
    }

    let names: Vec<String> = user_ids.iter().copied().map(generate_user_name).collect();
    sqlx::query!(
        r#"UPDATE users u SET name = generated.name
           FROM unnest($1::uuid[], $2::text[]) AS generated(id, name)
           WHERE u.id = generated.id AND u.name IS NULL"#,
        &user_ids,
        &names
    )
    .execute(db)
    .await?;

    tracing::info!("Stored the generated names of {} accounts", user_ids.len());
    Ok(())
}

async fn account_profile(
    auth_server: &AuthServerClient,
    user_id: Uuid,
) -> AppResult<AccountProfileDto> {
    auth_server
        .call::<(), _>(Method::GET, &format!("/accounts/{user_id}"), None, None)
        .await
}

/// Copies the address the account has now, and has the screens that show it
/// reload. Does nothing for an account the API has not seen.
pub async fn refresh_email(
    db: &PgPool,
    auth_server: &AuthServerClient,
    user_id: Uuid,
) -> AppResult<()> {
    let profile = match account_profile(auth_server, user_id).await {
        // Deleted since, so there is no address left to copy.
        Err(AppError::Forwarded { status, .. }) if status == StatusCode::NOT_FOUND => return Ok(()),
        profile => profile?,
    };

    let mut tx = db.begin().await?;
    let changed = sqlx::query!(
        r#"UPDATE users SET email = $2 WHERE id = $1 AND email IS DISTINCT FROM $2"#,
        user_id,
        profile.email
    )
    .execute(&mut *tx)
    .await?
    .rows_affected()
        == 1;

    if changed {
        publish(
            &mut *tx,
            [
                Notice::account(user_id, AccountTopic::Profile),
                Notice::admin(AdminTopic::Users),
            ],
        )
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

/// Keeps the time of the last sign-in current.
async fn remember_sign_in(db: &PgPool, user: &AuthUser) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE users
           SET last_login_at = GREATEST(last_login_at, $2)
           WHERE id = $1"#,
        user.user_id,
        user.authenticated_at,
    )
    .execute(db)
    .await?;

    Ok(())
}

/// Whether the user owns a group, which keeps their account from being
/// deleted. Locks the user's row until the transaction ends: a group created
/// for them or handed to them references that row, so neither can slip in
/// between this check and the deletion.
pub async fn lock_and_check_owns_group(
    conn: &mut sqlx::PgConnection,
    user_id: Uuid,
) -> AppResult<bool> {
    sqlx::query!(r#"SELECT id FROM users WHERE id = $1 FOR UPDATE"#, user_id)
        .fetch_optional(&mut *conn)
        .await?;

    Ok(sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM groups WHERE owner_id = $1) AS "owns!""#,
        user_id
    )
    .fetch_one(&mut *conn)
    .await?)
}

/// Deletes the user here and refuses their id for longer than any of their
/// access tokens lives. The authorization server deleted the account first.
pub async fn forget(conn: &mut sqlx::PgConnection, user_id: Uuid) -> AppResult<Option<String>> {
    let email = sqlx::query_scalar!(
        r#"WITH tombstone AS (
               INSERT INTO deleted_accounts (user_id) VALUES ($1)
               ON CONFLICT (user_id) DO UPDATE SET deleted_at = now()
           )
           DELETE FROM users WHERE id = $1 RETURNING email"#,
        user_id
    )
    .fetch_optional(&mut *conn)
    .await?;

    Ok(email)
}
