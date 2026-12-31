//! Turning an account away from the platform and letting it back in.

use super::{client::AuthServerClient, standing::is_superadmin, web_session};
use crate::{
    common::client::ClientInfo,
    error::{AppError, AppResult},
    realtime::event::{AccountTopic, AdminTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
};
use reqwest::Method;
use sqlx::PgPool;
use uuid::Uuid;

pub async fn ban_user(
    db: &PgPool,
    auth_server: &AuthServerClient,
    target_id: Uuid,
    admin_id: Uuid,
    client: &ClientInfo,
) -> AppResult<()> {
    if is_superadmin(db, target_id).await? {
        return Err(AppError::bad_request("Admins cannot be banned."));
    }

    let mut tx = db.begin().await?;

    sqlx::query!(
        r#"INSERT INTO banned_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING"#,
        target_id
    )
    .execute(&mut *tx)
    .await?;

    SecurityEvent::new(SecurityEventKind::AdminUserBanned)
        .user(target_id)
        .actor(admin_id)
        .client(client)
        .record(&mut *tx)
        .await?;

    // The authorization server ends every session and refuses new ones;
    // the web sessions here end with it.
    auth_server
        .execute::<()>(
            Method::PUT,
            &format!("/accounts/{target_id}/suspension"),
            None,
            None,
        )
        .await?;
    web_session::end_for_user(&mut *tx, target_id, None).await?;
    publish(
        &mut *tx,
        [
            Notice::account(target_id, AccountTopic::Security),
            Notice::admin(AdminTopic::Users),
        ],
    )
    .await?;
    tx.commit().await?;

    Ok(())
}

pub async fn unban_user(
    db: &PgPool,
    auth_server: &AuthServerClient,
    target_id: Uuid,
    admin_id: Uuid,
    client: &ClientInfo,
) -> AppResult<()> {
    let mut tx = db.begin().await?;

    sqlx::query!(r#"DELETE FROM banned_users WHERE user_id = $1"#, target_id)
        .execute(&mut *tx)
        .await?;

    SecurityEvent::new(SecurityEventKind::AdminUserUnbanned)
        .user(target_id)
        .actor(admin_id)
        .client(client)
        .record(&mut *tx)
        .await?;

    auth_server
        .delete(&format!("/accounts/{target_id}/suspension"))
        .await?;
    publish(&mut *tx, [Notice::admin(AdminTopic::Users)]).await?;
    tx.commit().await?;

    Ok(())
}
