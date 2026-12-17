//! Announces that a scheduled system announcement started or ended. Nothing
//! is written at either moment, so this worker publishes the live update a
//! write would have; `notice_due_at`, kept by a trigger, says when one is due.

use crate::{
    common::wakeup::Wakeup,
    realtime::event::{Notice, PlatformTopic, publish},
};
use sqlx::PgPool;
use std::time::Duration;

/// Catches what a wake-up cannot: announcements scheduled on another instance.
const RECHECK_INTERVAL: Duration = Duration::from_secs(60);

pub fn spawn(db: PgPool, wakeup: Wakeup) {
    tokio::spawn(async move {
        loop {
            let wait = match publish_due(&db).await {
                Ok(next_due) => next_due.map_or(RECHECK_INTERVAL, |due| due.min(RECHECK_INTERVAL)),
                Err(e) => {
                    tracing::warn!("System announcement notices failed: {e}");
                    RECHECK_INTERVAL
                }
            };
            tokio::select! {
                () = tokio::time::sleep(wait) => {}
                () = wakeup.woken() => {}
            }
        }
    });
}

/// Publishes the notices that are due and returns the time until the next.
async fn publish_due(db: &PgPool) -> sqlx::Result<Option<Duration>> {
    let mut tx = db.begin().await?;
    // An instance doing the same at once waits for these rows and then finds
    // them moved on, so each start and end is announced once.
    let due = sqlx::query!(
        r#"UPDATE system_announcements
           SET notice_due_at = CASE WHEN ends_at > now() THEN ends_at END
           WHERE notice_due_at <= now()"#
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if due > 0 {
        publish(
            &mut *tx,
            [Notice::platform(PlatformTopic::SystemAnnouncements)],
        )
        .await?;
    }
    tx.commit().await?;

    // Measured by the database's clock, the one the due times are compared to.
    let seconds_until_next = sqlx::query_scalar!(
        r#"SELECT EXTRACT(EPOCH FROM min(notice_due_at) - now())::float8 AS seconds
           FROM system_announcements WHERE notice_due_at IS NOT NULL"#
    )
    .fetch_one(db)
    .await?;

    Ok(seconds_until_next.map(|seconds| Duration::from_secs_f64(seconds.max(0.0))))
}
