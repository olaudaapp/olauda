//! Records the server's memory for the superadmin overview. Hetzner measures no
//! memory, so the server keeps its own samples, and deletes the ones that no
//! metrics window reaches anymore.

use super::dto::MetricsRange;
use crate::common::meminfo;
use sqlx::PgPool;
use std::time::Duration;
use tokio::time::MissedTickBehavior;

/// Short enough that the one-hour window, whose buckets are 15 seconds wide,
/// finds a sample in each bucket.
const SAMPLE_INTERVAL: Duration = Duration::from_secs(15);
const PRUNE_INTERVAL: Duration = Duration::from_secs(60 * 60);
/// The longest metrics window, so no sample a chart could show is deleted.
const RETENTION: Duration = MetricsRange::FourWeeks.span();

pub fn spawn(db: PgPool) {
    tokio::spawn(async move {
        // Not every platform has /proc; there the overview simply has no memory chart data.
        if let Err(e) = meminfo::read().await {
            tracing::warn!("Server memory is not sampled: {e}");
            return;
        }

        let mut sample = tokio::time::interval(SAMPLE_INTERVAL);
        sample.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let mut prune = tokio::time::interval(PRUNE_INTERVAL);
        prune.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            tokio::select! {
                _ = sample.tick() => {
                    if let Err(e) = record(&db).await {
                        tracing::warn!("Recording the server's memory failed: {e:#}");
                    }
                }
                _ = prune.tick() => {
                    if let Err(e) = prune_expired(&db).await {
                        tracing::warn!("Pruning the server's memory samples failed: {e:#}");
                    }
                }
            }
        }
    });
}

async fn record(db: &PgPool) -> anyhow::Result<()> {
    let usage = meminfo::read().await?;

    sqlx::query!(
        "INSERT INTO server_memory_samples (used_bytes, total_bytes) VALUES ($1, $2)",
        usage.used_bytes,
        usage.total_bytes,
    )
    .execute(db)
    .await?;
    Ok(())
}

async fn prune_expired(db: &PgPool) -> anyhow::Result<()> {
    sqlx::query!(
        "DELETE FROM server_memory_samples
         WHERE sampled_at < now() - make_interval(secs => $1)",
        RETENTION.as_secs_f64(),
    )
    .execute(db)
    .await?;
    Ok(())
}
