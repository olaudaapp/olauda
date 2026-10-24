//! Hands the events of the outbox to the event broker, oldest first, and
//! deletes them only once the broker holds them. Delivery is therefore at
//! least once: when the broker took a batch but the deletion did not commit,
//! the batch goes out again, under the same event ids.
//!
//! Several instances may relay at once; each locks the rows it hands on
//! (`FOR UPDATE SKIP LOCKED`), so no event goes out twice in the normal course.

use super::{AuthChange, AuthEvent, EVENT_FIELD, STREAM};
use chrono::{DateTime, TimeDelta, Utc};
use redis::{
    aio::ConnectionManager,
    streams::{StreamAddOptions, StreamTrimStrategy, StreamTrimmingMode},
};
use sqlx::{PgPool, postgres::PgListener};
use std::time::Duration;
use uuid::Uuid;

/// Rung by `record_event()` for every transaction that recorded events.
const DOORBELL: &str = "event_outbox";
const BATCH_SIZE: i64 = 100;
/// Covers a doorbell rung while the relay was not listening.
const POLL_INTERVAL: Duration = Duration::from_secs(5);
const RETRY_DELAY: Duration = Duration::from_secs(5);
/// How long the stream keeps an entry, for a consumer that was down. Its
/// state catches up anyway: an ended web session ends at its next refresh.
const RETENTION: TimeDelta = TimeDelta::days(7);

/// Runs for as long as the server does. Until the broker answers, events wait
/// in the outbox.
pub fn spawn(db: PgPool, broker: ConnectionManager) {
    tokio::spawn(async move {
        loop {
            if let Err(err) = relay(&db, broker.clone()).await {
                tracing::warn!("Event relay interrupted: {err:#}");
            }
            tokio::time::sleep(RETRY_DELAY).await;
        }
    });
}

async fn relay(db: &PgPool, mut broker: ConnectionManager) -> anyhow::Result<()> {
    let mut doorbell = PgListener::connect_with(db).await?;
    doorbell.listen(DOORBELL).await?;

    loop {
        while hand_on_batch(db, &mut broker).await? == BATCH_SIZE {}

        // A timeout is the poll; whatever rang meanwhile is in the next batch.
        if let Ok(rung) = tokio::time::timeout(POLL_INTERVAL, doorbell.recv()).await {
            rung?;
        }
    }
}

struct OutboxRow {
    id: i64,
    event_id: Uuid,
    payload: serde_json::Value,
    created_at: DateTime<Utc>,
}

impl OutboxRow {
    fn into_event(self) -> serde_json::Result<AuthEvent> {
        Ok(AuthEvent {
            id: self.event_id,
            occurred_at: self.created_at,
            change: serde_json::from_value::<AuthChange>(self.payload)?,
        })
    }
}

/// Returns how many events it handed on.
async fn hand_on_batch(db: &PgPool, broker: &mut ConnectionManager) -> anyhow::Result<i64> {
    let mut tx = db.begin().await?;
    let rows = sqlx::query_as!(
        OutboxRow,
        r#"SELECT id, event_id, payload, created_at FROM event_outbox
           ORDER BY id
           LIMIT $1
           FOR UPDATE SKIP LOCKED"#,
        BATCH_SIZE
    )
    .fetch_all(&mut *tx)
    .await?;
    if rows.is_empty() {
        return Ok(0);
    }

    let ids: Vec<i64> = rows.iter().map(|row| row.id).collect();
    let entries: Vec<String> = rows
        .into_iter()
        .filter_map(|row| {
            let id = row.id;
            row.into_event()
                .and_then(|event| serde_json::to_string(&event))
                .inspect_err(|err| tracing::error!("Outbox event {id} is no AuthChange: {err}"))
                .ok()
        })
        .collect();

    // One transaction at the broker: the batch is added whole or not at all.
    let mut add = redis::pipe();
    add.atomic();
    let trim = StreamAddOptions::default().trim(StreamTrimStrategy::minid(
        StreamTrimmingMode::Approx,
        retained_from(Utc::now()),
    ));
    for entry in &entries {
        add.xadd_options(STREAM, "*", &[(EVENT_FIELD, entry)], &trim)
            .ignore();
    }
    if !entries.is_empty() {
        add.query_async::<()>(broker).await?;
    }

    sqlx::query!("DELETE FROM event_outbox WHERE id = ANY($1)", &ids)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    Ok(ids.len() as i64)
}

/// The oldest stream entry id still kept; entry ids start with their time in
/// milliseconds.
fn retained_from(now: DateTime<Utc>) -> String {
    format!("{}-0", (now - RETENTION).timestamp_millis())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::SessionRef;

    #[test]
    fn an_outbox_row_becomes_the_event_it_records() {
        let user_id = Uuid::from_u128(1);
        let session_id = Uuid::from_u128(2);
        let row = OutboxRow {
            id: 7,
            event_id: Uuid::from_u128(3),
            payload: serde_json::json!({
                "type": "sessionEnded",
                "userId": user_id,
                "sessionId": session_id,
            }),
            created_at: DateTime::UNIX_EPOCH,
        };

        assert_eq!(
            row.into_event().unwrap(),
            AuthEvent {
                id: Uuid::from_u128(3),
                occurred_at: DateTime::UNIX_EPOCH,
                change: AuthChange::SessionEnded(SessionRef {
                    user_id,
                    session_id
                }),
            }
        );
    }

    #[test]
    fn the_stream_keeps_a_week() {
        let now = DateTime::from_timestamp_millis(1_800_000_000_000).unwrap();
        assert_eq!(retained_from(now), "1799395200000-0");
    }
}
