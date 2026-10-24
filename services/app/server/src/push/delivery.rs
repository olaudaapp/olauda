//! Sends what `notification` recorded. Each delivery is written in its
//! recipient's language, encrypted for its device and handed to Apple or
//! Google. What they could not take is tried again a few times, further
//! apart each time; a device they no longer know is forgotten.

use super::{
    apns::{Apns, ApnsNotification},
    devices,
    dto::{NativeApp, PushPayload, PushService},
    encryption::{self, DeviceKey},
    fcm::{Fcm, FcmNotification},
    messages::Alert,
    notification::Notification,
};
use crate::{
    common::{locale::Locale, sealed::SealingKey, wakeup::Wakeup},
    state::AppState,
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::{DateTime, Utc};
use futures_util::{StreamExt, stream};
use reqwest::Client;
use sqlx::{PgPool, types::Json};
use std::time::Duration;
use tokio::time::MissedTickBehavior;
use uuid::Uuid;

/// Recording a notification wakes the sender; the interval catches retries
/// and what other instances recorded.
const POLL_INTERVAL: Duration = Duration::from_secs(60);
const BATCH_SIZE: i64 = 100;
/// Both services take many requests at once over one connection.
const CONCURRENT_SENDS: usize = 16;
const MAX_ATTEMPTS: i16 = 5;
/// The first retry waits two minutes, each further one twice as long, which
/// also outlasts a whole batch of sends timing out.
const FIRST_RETRY_SECS: f64 = 120.0;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// What became of one delivery.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Delivered,
    /// The service could not take it now.
    Retry,
    /// The service no longer knows the device.
    Gone,
    /// It cannot be delivered, now or later.
    Failed,
}

pub fn spawn(state: &AppState) -> anyhow::Result<()> {
    let http = Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .user_agent("olauda-api/v2")
        .build()?;
    let push = &state.config.push;
    if push.apns.is_none() {
        tracing::info!("APNS_KEY is not set; iOS devices receive no notifications.");
    }
    if push.fcm.is_none() {
        tracing::info!("FCM_SERVICE_ACCOUNT is not set; Android devices receive no notifications.");
    }

    let worker = Worker {
        db: state.db.clone(),
        secrets: state.push_secrets.clone(),
        apns: push
            .apns
            .as_ref()
            .map(|config| Apns::new(http.clone(), config)),
        fcm: push.fcm.as_ref().map(|config| Fcm::new(http, config)),
    };
    let wakeup: Wakeup = state.push_deliveries.clone();

    tokio::spawn(async move {
        let mut interval = tokio::time::interval(POLL_INTERVAL);
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            tokio::select! {
                _ = interval.tick() => {}
                () = wakeup.woken() => {}
            }
            if let Err(e) = worker.deliver_pending().await {
                tracing::warn!("Push delivery pass failed: {e}");
            }
        }
    });
    Ok(())
}

struct Worker {
    db: PgPool,
    secrets: SealingKey,
    apns: Option<Apns>,
    fcm: Option<Fcm>,
}

struct DueDelivery {
    notification_id: Uuid,
    device_id: Uuid,
    /// This one included.
    attempts: i16,
    group_id: Uuid,
    group_name: String,
    notification: Json<Notification>,
    expires_at: DateTime<Utc>,
    service: PushService,
    app: NativeApp,
    token: String,
    public_key: Vec<u8>,
    auth_secret: String,
    language: Option<String>,
}

impl Worker {
    async fn deliver_pending(&self) -> sqlx::Result<()> {
        loop {
            let due = self.claim().await?;
            let claimed = due.len();

            let outcomes: Vec<_> = stream::iter(due)
                .map(|delivery| async move {
                    let outcome = self.deliver(&delivery).await;
                    (delivery, outcome)
                })
                .buffer_unordered(CONCURRENT_SENDS)
                .collect()
                .await;
            self.settle(&outcomes).await?;

            if (claimed as i64) < BATCH_SIZE {
                break;
            }
        }

        devices::forget_unseen(&self.db).await?;
        sqlx::query!(
            r#"DELETE FROM push_notifications n
               WHERE n.expires_at <= now()
                  OR NOT EXISTS (SELECT 1 FROM push_deliveries d WHERE d.notification_id = n.id)"#
        )
        .execute(&self.db)
        .await?;
        Ok(())
    }

    /// Takes the deliveries that are due and counts the attempt, which also
    /// sets when the next one would be. Skipping locked rows lets several
    /// instances send side by side.
    async fn claim(&self) -> sqlx::Result<Vec<DueDelivery>> {
        sqlx::query_as!(
            DueDelivery,
            r#"WITH due AS (
                   SELECT d.notification_id, d.device_id
                   FROM push_deliveries d
                   JOIN push_notifications n ON n.id = d.notification_id
                   WHERE d.next_attempt_at <= now() AND n.expires_at > now()
                   ORDER BY d.next_attempt_at
                   LIMIT $1
                   FOR UPDATE OF d SKIP LOCKED
               ),
               claimed AS (
                   UPDATE push_deliveries d
                   SET attempts = d.attempts + 1,
                       next_attempt_at = now() + make_interval(secs => $2 * power(2, d.attempts))
                   FROM due
                   WHERE d.notification_id = due.notification_id AND d.device_id = due.device_id
                   RETURNING d.notification_id, d.device_id, d.attempts
               )
               SELECT c.notification_id, c.device_id, c.attempts,
                      n.group_id, g.name AS group_name,
                      n.notification AS "notification: Json<Notification>", n.expires_at,
                      dev.service AS "service: PushService", dev.app AS "app: NativeApp",
                      dev.token, dev.public_key, dev.auth_secret,
                      u.preferences ->> 'language' AS language
               FROM claimed c
               JOIN push_notifications n ON n.id = c.notification_id
               JOIN groups g ON g.id = n.group_id
               JOIN push_devices dev ON dev.id = c.device_id
               JOIN users u ON u.id = dev.user_id"#,
            BATCH_SIZE,
            FIRST_RETRY_SECS
        )
        .fetch_all(&self.db)
        .await
    }

    async fn deliver(&self, delivery: &DueDelivery) -> Outcome {
        let key = self
            .secrets
            .open(&delivery.auth_secret)
            .and_then(|auth_secret| DeviceKey::new(&delivery.public_key, &auth_secret));
        let Some(key) = key else {
            tracing::error!(device = %delivery.device_id, "A device's notification key cannot be read");
            return Outcome::Gone;
        };

        let locale = Locale::from_stored(delivery.language.as_deref());
        let notification = &delivery.notification.0;
        let alert = match notification {
            Notification::Announcement { content, .. } => {
                Alert::announcement(&delivery.group_name, content)
            }
            Notification::ScheduleChange(change) => {
                Alert::schedule_change(locale, &delivery.group_name, change)
            }
        };
        let tag = notification.tag();
        let payload = PushPayload {
            title: &alert.title,
            body: &alert.body,
            tag: &tag,
            target: notification.target(delivery.group_id),
        };
        let Ok(plaintext) = serde_json::to_vec(&payload) else {
            return Outcome::Failed;
        };
        let ciphertext = BASE64_URL_SAFE_NO_PAD.encode(encryption::encrypt(&key, &plaintext));

        match delivery.service {
            PushService::Apns | PushService::ApnsSandbox => {
                let Some(apns) = &self.apns else {
                    return Outcome::Failed;
                };
                let collapse_id = notification.collapse_id();
                apns.send(&ApnsNotification {
                    service: delivery.service,
                    device_token: &delivery.token,
                    topic: delivery.app.bundle_id(),
                    ciphertext: &ciphertext,
                    placeholder: Alert::undecryptable(locale),
                    collapse_id: collapse_id.as_deref(),
                    expires_at: delivery.expires_at,
                })
                .await
            }
            PushService::Fcm => {
                let Some(fcm) = &self.fcm else {
                    return Outcome::Failed;
                };
                fcm.send(&FcmNotification {
                    device_token: &delivery.token,
                    ciphertext: &ciphertext,
                    expires_at: delivery.expires_at,
                })
                .await
            }
        }
    }

    /// Ends the deliveries that are done, gives up on those out of attempts
    /// and forgets the devices that are gone. A retry keeps its row, which
    /// the claim already set to its next attempt.
    async fn settle(&self, outcomes: &[(DueDelivery, Outcome)]) -> sqlx::Result<()> {
        let mut done_notifications = Vec::new();
        let mut done_devices = Vec::new();
        let mut gone_devices = Vec::new();

        for (delivery, outcome) in outcomes {
            match outcome {
                Outcome::Gone => gone_devices.push(delivery.device_id),
                Outcome::Retry if delivery.attempts < MAX_ATTEMPTS => {}
                Outcome::Delivered | Outcome::Retry | Outcome::Failed => {
                    done_notifications.push(delivery.notification_id);
                    done_devices.push(delivery.device_id);
                }
            }
        }

        if !done_notifications.is_empty() {
            sqlx::query!(
                r#"DELETE FROM push_deliveries d
                   USING unnest($1::uuid[], $2::uuid[]) AS done(notification_id, device_id)
                   WHERE d.notification_id = done.notification_id AND d.device_id = done.device_id"#,
                &done_notifications,
                &done_devices
            )
            .execute(&self.db)
            .await?;
        }
        if !gone_devices.is_empty() {
            sqlx::query!(
                r#"DELETE FROM push_devices WHERE id = ANY($1)"#,
                &gone_devices
            )
            .execute(&self.db)
            .await?;
        }
        Ok(())
    }
}
