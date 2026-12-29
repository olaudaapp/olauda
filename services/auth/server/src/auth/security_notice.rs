//! Emails that tell account owners about changes to how their account is
//! secured, so a change they did not make cannot go unnoticed.

use crate::{
    common::{
        email::{EmailService, SecurityNotice},
        locale::Locale,
    },
    error::{AppError, AppResult},
};
use sqlx::PgPool;
use std::{
    sync::{LazyLock, Mutex, PoisonError},
    time::Duration,
};
use tokio::task::JoinSet;
use uuid::Uuid;

/// Notices still on their way, so a shutdown can wait for them.
static PENDING: LazyLock<Mutex<JoinSet<()>>> = LazyLock::new(|| Mutex::new(JoinSet::new()));

/// Sends the notice in the background once the change is committed: a slow or
/// failing mail provider must neither delay nor undo a change that already
/// took effect, so a failure is only logged.
pub fn notify(db: &PgPool, email: &EmailService, user_id: Uuid, event: SecurityNotice) {
    let (db, email) = (db.clone(), email.clone());

    in_background(user_id, event, async move {
        send(&db, &email, user_id, event).await
    });
}

/// Like [`notify`], to an address the account no longer has.
pub fn notify_former_address(
    email: &EmailService,
    user_id: Uuid,
    address: String,
    locale: Locale,
    event: SecurityNotice,
) {
    let email = email.clone();

    in_background(user_id, event, async move {
        email.send_security_notice(&address, locale, event).await
    });
}

fn in_background(
    user_id: Uuid,
    event: SecurityNotice,
    sending: impl Future<Output = AppResult<()>> + Send + 'static,
) {
    let mut pending = PENDING.lock().unwrap_or_else(PoisonError::into_inner);
    while pending.try_join_next().is_some() {}
    pending.spawn(async move {
        if let Err(e) = sending.await {
            tracing::warn!(%user_id, ?event, "Security notice not sent: {e}");
        }
    });
}

/// Waits, at most `grace`, for the notices still being sent, so a deploy does
/// not drop the email about a change the user just made.
pub async fn finish_pending(grace: Duration) {
    let mut pending = std::mem::take(&mut *PENDING.lock().unwrap_or_else(PoisonError::into_inner));
    if pending.is_empty() {
        return;
    }
    if tokio::time::timeout(grace, async {
        while pending.join_next().await.is_some() {}
    })
    .await
    .is_err()
    {
        tracing::warn!(
            "{} security notices not sent before shutdown",
            pending.len()
        );
    }
}

async fn send(
    db: &PgPool,
    email: &EmailService,
    user_id: Uuid,
    event: SecurityNotice,
) -> AppResult<()> {
    let recipient = sqlx::query!(
        r#"SELECT email, language FROM accounts WHERE id = $1"#,
        user_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::internal("Account vanished before its security notice was sent"))?;

    email
        .send_security_notice(
            &recipient.email,
            Locale::from_stored(Some(&recipient.language)),
            event,
        )
        .await
}
