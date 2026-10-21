//! Deletes stored files that nothing uses anymore (`orphaned_assets()` in the
//! database), in Cloudinary first and then from the inventory. Removing a file
//! wakes the sweep, so it is gone within moments, CDN caches included.

use crate::common::{
    cloudinary::{Cloudinary, ResourceType},
    wakeup::Wakeup,
};
use sqlx::PgPool;
use std::time::Duration;
use tokio::time::MissedTickBehavior;

/// Catches what a wake-up cannot: uploads nobody used, files freed on another
/// instance or by the database's own retention jobs, and retries.
const SWEEP_INTERVAL: Duration = Duration::from_secs(5 * 60);
/// Bounds the Cloudinary calls of one pass; a backlog drains over several.
const SWEEP_BATCH_SIZE: i64 = 100;
/// Its heartbeat tells the superadmin overview whether the sweep keeps up.
const SWEEP_WORKER: &str = "asset-sweep";

pub fn spawn(db: PgPool, cloudinary: Cloudinary, wakeup: Wakeup) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(SWEEP_INTERVAL);
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            tokio::select! {
                _ = interval.tick() => {}
                () = wakeup.woken() => {}
            }
            if let Err(e) = sweep_until_clean(&db, &cloudinary).await {
                tracing::warn!("Asset sweep failed: {e}");
            }
        }
    });
}

/// Deleting a document frees its preview and PDF, so passes repeat until one
/// finds nothing more to delete.
async fn sweep_until_clean(db: &PgPool, cloudinary: &Cloudinary) -> sqlx::Result<()> {
    loop {
        let pass = sweep_once(db, cloudinary).await?;
        if pass.deleted == 0 || pass.deleted < pass.picked {
            return Ok(());
        }
    }
}

struct Pass {
    picked: usize,
    deleted: usize,
}

async fn sweep_once(db: &PgPool, cloudinary: &Cloudinary) -> sqlx::Result<Pass> {
    let orphaned = sqlx::query!(
        r#"SELECT id AS "id!", public_id AS "public_id!",
                  resource_type AS "resource_type!: ResourceType"
           FROM orphaned_assets()
           ORDER BY uploaded_at
           LIMIT $1"#,
        SWEEP_BATCH_SIZE
    )
    .fetch_all(db)
    .await?;

    let picked = orphaned.len();
    let mut deleted = Vec::with_capacity(picked);
    for asset in orphaned {
        match cloudinary
            .destroy(&asset.public_id, asset.resource_type)
            .await
        {
            Ok(()) => deleted.push(asset.id),
            // Stays recorded and is retried on the next pass.
            Err(e) => tracing::warn!(public_id = asset.public_id, "Cloudinary delete failed: {e}"),
        }
    }

    // Only rows that are still orphaned go: a file a report pinned in the
    // meantime keeps its record, so the batch never fails on its reference.
    if !deleted.is_empty() {
        sqlx::query!(
            r#"DELETE FROM assets
               WHERE id = ANY($1) AND id IN (SELECT id FROM orphaned_assets())"#,
            &deleted
        )
        .execute(db)
        .await?;
    }

    // A pass only counts once every orphan it picked is gone, so a Cloudinary
    // outage shows up in the overview instead of hiding behind a running loop.
    if deleted.len() == picked {
        sqlx::query!(
            r#"INSERT INTO worker_heartbeats (worker, succeeded_at) VALUES ($1, now())
               ON CONFLICT (worker) DO UPDATE SET succeeded_at = EXCLUDED.succeeded_at"#,
            SWEEP_WORKER
        )
        .execute(db)
        .await?;
    }

    Ok(Pass {
        picked,
        deleted: deleted.len(),
    })
}
