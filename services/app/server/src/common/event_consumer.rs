//! Reads another service's events from the event broker (a Redis stream)
//! with a consumer group, so every API instance shares the stream's events
//! and each event is handled by one of them.
//!
//! Delivery is at least once. An event is acknowledged only after its
//! handler committed, so an instance that stops halfway leaves its events
//! pending, and whichever instance runs next claims them once they have been
//! idle for [`CLAIM_IDLE`]. Handlers must therefore be idempotent: the
//! producer may also hand an event on twice, under the same id. An event
//! that keeps failing is given up after [`MAX_DELIVERIES`], so it cannot
//! hold up the ones after it for good.

use redis::{
    AsyncConnectionConfig, AsyncTypedCommands, RedisResult,
    aio::MultiplexedConnection,
    streams::{StreamAutoClaimOptions, StreamId, StreamReadOptions, StreamReadReply},
};
use serde::de::DeserializeOwned;
use std::{
    collections::HashMap,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::time::Instant;

/// How long a read waits for new events before the consumer looks after
/// stale ones.
const BLOCK: Duration = Duration::from_secs(5);
const BATCH_SIZE: usize = 100;
/// Pending this long, an event's consumer is taken to be gone or failing.
const CLAIM_IDLE: Duration = Duration::from_secs(60);
const CLAIM_INTERVAL: Duration = Duration::from_secs(30);
const MAX_DELIVERIES: usize = 10;
/// A consumer left behind by an earlier container is forgotten once it holds
/// nothing and was idle this long.
const DEPARTED_AFTER: Duration = Duration::from_secs(60 * 60);
const RETRY_DELAY: Duration = Duration::from_secs(5);
/// Waiting or pending this long, an event counts as overdue.
const OVERDUE_AFTER: Duration = Duration::from_secs(5 * 60);

/// One stream read by one consumer group.
#[derive(Debug, Clone, Copy)]
pub struct Subscription {
    /// The producer's stream, such as `auth:events`.
    pub stream: &'static str,
    /// The consuming service; every instance of it shares the group.
    pub group: &'static str,
    /// The entry field that holds the event as JSON.
    pub field: &'static str,
}

/// Acts on a batch of events in the order they were published.
pub trait EventHandler: Send + Sync + 'static {
    type Event: DeserializeOwned + Send;

    /// An error leaves the whole batch pending, to be delivered again.
    fn handle(&self, events: Vec<Self::Event>) -> impl Future<Output = anyhow::Result<()>> + Send;
}

/// Consumes the subscription for as long as the server runs, reconnecting
/// whenever the broker goes away.
pub fn spawn<H: EventHandler>(broker: redis::Client, subscription: Subscription, handler: H) {
    let consumer = Consumer {
        subscription,
        name: consumer_name(),
        handler,
    };
    tokio::spawn(async move {
        loop {
            if let Err(err) = consumer.consume(&broker).await {
                tracing::warn!(
                    "Reading {} interrupted: {err:#}",
                    consumer.subscription.stream
                );
            }
            tokio::time::sleep(RETRY_DELAY).await;
        }
    });
}

/// Unique per process, so a restarted container never takes over the
/// pending events of its predecessor unseen; they are claimed instead.
fn consumer_name() -> String {
    let host = std::env::var("HOSTNAME").unwrap_or_else(|_| "api".to_owned());
    format!("{host}-{}", uuid::Uuid::new_v4().simple())
}

struct Consumer<H> {
    subscription: Subscription,
    name: String,
    handler: H,
}

impl<H: EventHandler> Consumer<H> {
    async fn consume(&self, broker: &redis::Client) -> anyhow::Result<()> {
        // Reads block on the server, so they need longer than other commands.
        let config = AsyncConnectionConfig::new().set_response_timeout(Some(BLOCK * 2));
        let mut conn = broker
            .get_multiplexed_async_connection_with_config(&config)
            .await?;
        self.join_group(&mut conn).await?;

        let mut next_claim = Instant::now();
        loop {
            if Instant::now() >= next_claim {
                self.claim_stale(&mut conn).await?;
                self.forget_departed(&mut conn).await?;
                next_claim = Instant::now() + CLAIM_INTERVAL;
            }

            let Subscription { stream, group, .. } = self.subscription;
            let read = StreamReadOptions::default()
                .group(group, &self.name)
                .block(BLOCK.as_millis() as usize)
                .count(BATCH_SIZE);
            let reply: Option<StreamReadReply> =
                conn.xread_options(&[stream], &[">"], &read).await?;
            let entries = reply
                .into_iter()
                .flat_map(|reply| reply.keys)
                .flat_map(|key| key.ids)
                .collect();
            self.deliver(&mut conn, entries).await?;
        }
    }

    /// The group starts at the stream's first entry, so events published
    /// before the API first ran are handled too.
    async fn join_group(&self, conn: &mut MultiplexedConnection) -> RedisResult<()> {
        let Subscription { stream, group, .. } = self.subscription;
        match conn.xgroup_create_mkstream(stream, group, "0").await {
            Err(err) if err.code() == Some("BUSYGROUP") => Ok(()),
            other => other.map(drop),
        }
    }

    async fn deliver(
        &self,
        conn: &mut MultiplexedConnection,
        entries: Vec<StreamId>,
    ) -> anyhow::Result<()> {
        if entries.is_empty() {
            return Ok(());
        }
        let Subscription {
            stream,
            group,
            field,
        } = self.subscription;

        let ids: Vec<&str> = entries.iter().map(|entry| entry.id.as_str()).collect();
        // An entry that is no event never becomes one; acknowledging it keeps
        // it from being delivered again.
        let events = entries
            .iter()
            .filter_map(|entry| {
                decode(entry, field)
                    .inspect_err(|err| {
                        tracing::error!("Unreadable entry {} on {stream}: {err}", entry.id);
                    })
                    .ok()
            })
            .collect();

        self.handler.handle(events).await?;
        conn.xack(stream, group, &ids).await?;
        Ok(())
    }

    /// Takes over what other consumers (or this one, after a failed batch)
    /// left pending.
    async fn claim_stale(&self, conn: &mut MultiplexedConnection) -> anyhow::Result<()> {
        let Subscription { stream, group, .. } = self.subscription;
        let mut cursor = "0-0".to_owned();
        loop {
            let reply = conn
                .xautoclaim_options(
                    stream,
                    group,
                    &self.name,
                    CLAIM_IDLE.as_millis() as usize,
                    &cursor,
                    StreamAutoClaimOptions::default().count(BATCH_SIZE),
                )
                .await?;

            let (retried, given_up) = self.split_given_up(conn, reply.claimed).await?;
            if !given_up.is_empty() {
                tracing::error!(
                    "Giving up on {} entries of {stream} after {MAX_DELIVERIES} deliveries: {given_up:?}",
                    given_up.len()
                );
                conn.xack(stream, group, &given_up).await?;
            }
            self.deliver(conn, retried).await?;

            if reply.next_stream_id == "0-0" {
                return Ok(());
            }
            cursor = reply.next_stream_id;
        }
    }

    /// Separates the claimed entries delivered too often already.
    async fn split_given_up(
        &self,
        conn: &mut MultiplexedConnection,
        claimed: Vec<StreamId>,
    ) -> RedisResult<(Vec<StreamId>, Vec<String>)> {
        let (Some(first), Some(last)) = (claimed.first(), claimed.last()) else {
            return Ok((claimed, Vec::new()));
        };
        let Subscription { stream, group, .. } = self.subscription;
        // Entries of this consumer that were not claimed now (pending but not
        // idle long enough) can lie in the same range, so it is read page by
        // page until its end rather than taking just the first few.
        let mut deliveries: HashMap<String, usize> = HashMap::with_capacity(claimed.len());
        let mut start = first.id.clone();
        loop {
            let page = conn
                .xpending_consumer_count(stream, group, &start, &last.id, BATCH_SIZE, &self.name)
                .await?
                .ids;
            let Some(last_seen) = page.last().map(|pending| pending.id.clone()) else {
                break;
            };
            let page_len = page.len();
            deliveries.extend(
                page.into_iter()
                    .map(|pending| (pending.id, pending.times_delivered)),
            );
            if page_len < BATCH_SIZE || last_seen == last.id {
                break;
            }
            // An exclusive start, so the page ends where the next one begins.
            start = format!("({last_seen}");
        }

        let (given_up, retried): (Vec<_>, Vec<_>) = claimed
            .into_iter()
            .partition(|entry| deliveries.get(&entry.id).copied().unwrap_or(0) > MAX_DELIVERIES);
        Ok((
            retried,
            given_up.into_iter().map(|entry| entry.id).collect(),
        ))
    }

    async fn forget_departed(&self, conn: &mut MultiplexedConnection) -> RedisResult<()> {
        let Subscription { stream, group, .. } = self.subscription;
        let consumers = conn.xinfo_consumers(stream, group).await?.consumers;
        for consumer in consumers {
            if consumer.name != self.name
                && consumer.pending == 0
                && consumer.idle > DEPARTED_AFTER.as_millis() as usize
            {
                conn.xgroup_delconsumer(stream, group, &consumer.name)
                    .await?;
            }
        }
        Ok(())
    }
}

fn decode<E: DeserializeOwned>(entry: &StreamId, field: &str) -> anyhow::Result<E> {
    let json: String = entry
        .get(field)
        .ok_or_else(|| anyhow::anyhow!("no field `{field}`"))?;
    Ok(serde_json::from_str(&json)?)
}

/// How many events of the subscription wait longer than they should, either
/// undelivered (no instance reads) or pending (handling keeps failing).
pub async fn overdue_count(broker: &redis::Client, subscription: Subscription) -> RedisResult<i64> {
    let Subscription { stream, group, .. } = subscription;
    let mut conn = broker.get_multiplexed_async_connection().await?;
    let cutoff = format!("{}-0", unix_millis(SystemTime::now() - OVERDUE_AFTER));

    let groups = match conn.xinfo_groups(stream).await {
        Ok(reply) => reply.groups,
        // Nothing was ever published.
        Err(err) if err.to_string().contains("no such key") => return Ok(0),
        Err(err) => return Err(err),
    };
    let delivered_up_to = groups
        .into_iter()
        .find(|info| info.name == group)
        .map_or_else(|| "0-0".to_owned(), |info| info.last_delivered_id);

    let limit = 1000;
    let undelivered: Vec<redis::Value> = redis::cmd("XRANGE")
        .arg(stream)
        .arg(format!("({delivered_up_to}"))
        .arg(&cutoff)
        .arg("COUNT")
        .arg(limit)
        .query_async(&mut conn)
        .await?;
    let stuck: Vec<redis::Value> = redis::cmd("XPENDING")
        .arg(stream)
        .arg(group)
        .arg("IDLE")
        .arg(OVERDUE_AFTER.as_millis() as u64)
        .arg("-")
        .arg("+")
        .arg(limit)
        .query_async(&mut conn)
        .await
        .or_else(|err| {
            // Without the group, nothing was delivered yet.
            if err.code() == Some("NOGROUP") {
                Ok(Vec::new())
            } else {
                Err(err)
            }
        })?;

    Ok((undelivered.len() + stuck.len()) as i64)
}

fn unix_millis(at: SystemTime) -> u128 {
    at.duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}
