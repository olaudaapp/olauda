use super::{
    PushRegistration,
    lesson_change::{Change, LessonChange, Planned},
    providers::{Outcome, Providers},
    registration_key,
};
use crate::{
    common::{
        cloudinary::{Cloudinary, Delivery as ImageDelivery},
        locale::Locale,
        sealed::SealingKey,
    },
    group::dto::ScheduleConfigDto,
    state::AppState,
};
use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use chrono::{NaiveDate, NaiveDateTime};
use futures_util::{StreamExt, stream};
use serde::Serialize;
use sqlx::PgPool;
use std::{borrow::Cow, time::Duration};
use uuid::Uuid;

#[derive(Serialize)]
struct Alert<'a> {
    title: &'a str,
    body: &'a str,
    /// Inside the sealed payload, so Apple and Google never learn the group.
    #[serde(skip_serializing_if = "Option::is_none")]
    target: Option<Target>,
    /// The group's picture, which the app shows in place of its own icon.
    /// A group without one gets its initial, as in the app.
    #[serde(skip_serializing_if = "Option::is_none")]
    image: Option<String>,
}

/// Where tapping the notification leads in the app. Platform announcements
/// have none: the app shows them on every page.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "view", rename_all = "camelCase")]
enum Target {
    Announcement { group: Uuid, announcement: Uuid },
    Schedule { group: Uuid },
}

impl Target {
    fn of(group: Option<Uuid>, announcement: Option<Uuid>) -> Option<Self> {
        match (group?, announcement) {
            (group, Some(announcement)) => Some(Self::Announcement {
                group,
                announcement,
            }),
            (group, None) => Some(Self::Schedule { group }),
        }
    }
}

fn schedule_message(language: Locale) -> &'static str {
    match language {
        Locale::De => "Dein Stundenplan hat sich geändert.",
        Locale::En => "Your schedule changed.",
        Locale::Es => "Tu horario cambió.",
        Locale::Fr => "Ton emploi du temps a changé.",
        Locale::Tr => "Ders programın değişti.",
    }
}

const SEALED_ALERT_BYTES: usize = 2048;

/// CryptoKit's combined representation: nonce, ciphertext, authentication tag.
/// Pad both kinds of alert to the same size to conceal the length of the post.
fn encrypt(key: &str, mut alert: Alert<'_>) -> Option<String> {
    let cipher = Aes256Gcm::new_from_slice(&BASE64_STANDARD.decode(key).ok()?).ok()?;
    let mut bytes = serde_json::to_vec(&alert).ok()?;
    // A long post still arrives, with the group's initial for a picture.
    if bytes.len() > SEALED_ALERT_BYTES && alert.image.take().is_some() {
        bytes = serde_json::to_vec(&alert).ok()?;
    }
    if bytes.len() > SEALED_ALERT_BYTES {
        return None;
    }
    bytes.resize(SEALED_ALERT_BYTES, b' ');
    let mut nonce = [0; 12];
    OsRng.fill_bytes(&mut nonce);
    let encrypted = cipher.encrypt(&Nonce::from(nonce), bytes.as_slice()).ok()?;
    let mut combined = nonce.to_vec();
    combined.extend(encrypted);
    Some(BASE64_STANDARD.encode(combined))
}

struct Worker {
    db: PgPool,
    key: SealingKey,
    providers: Providers,
    cloudinary: Cloudinary,
}

pub fn spawn(state: &AppState) {
    // A broken provider setting must not keep the API from starting.
    let providers = Providers::from_env().unwrap_or_else(|error| {
        tracing::error!(%error, "Push notifications disabled: invalid provider settings");
        None
    });
    // Registrations and queued jobs must age out even with a provider disabled.
    let db = state.db.clone();
    tokio::spawn(async move {
        loop {
            if let Err(error) = sqlx::query!(
                r#"WITH expired AS (
                    DELETE FROM push_deliveries WHERE created_at < now() - interval '1 hour'
                )
                DELETE FROM push_devices WHERE renewed_at < now() - interval '30 days'"#
            )
            .execute(&db)
            .await
            {
                tracing::warn!(%error, "Push cleanup failed");
            }
            tokio::time::sleep(Duration::from_secs(3600)).await;
        }
    });
    let Some(providers) = providers else {
        return;
    };
    let worker = Worker {
        db: state.db.clone(),
        key: registration_key(state),
        providers,
        cloudinary: state.cloudinary.clone(),
    };
    tokio::spawn(async move {
        loop {
            match worker.batch().await {
                Ok(true) => continue,
                Ok(false) => (),
                Err(error) => tracing::warn!(%error, "Push queue unavailable"),
            }
            tokio::time::sleep(Duration::from_secs(3)).await;
        }
    });
}

struct Delivery {
    id: i64,
    session_id: Uuid,
    registration: String,
    title: String,
    announcement: Option<String>,
    language: Option<String>,
    eligible: bool,
    group_id: Option<Uuid>,
    group_avatar: Option<String>,
    announcement_id: Option<Uuid>,
    week_start: Option<NaiveDate>,
    lesson_day: Option<i32>,
    lesson_slot: Option<i32>,
    lesson_periods: Option<i32>,
    lesson_subject: Option<String>,
    change_day: Option<String>,
    change_slot: Option<i32>,
    change_periods: Option<i32>,
    change_subject: Option<String>,
    change_room: Option<String>,
    change_cancelled: Option<bool>,
    /// The group's wall-clock time, for lesson changes only.
    group_now: Option<NaiveDateTime>,
    schedule_config: Option<serde_json::Value>,
}

impl Delivery {
    /// The changed lesson as it stands now; `None` for any other notice and
    /// for a lesson that left the timetable or has no subject.
    fn lesson_change(&self) -> Option<LessonChange<'_>> {
        let planned = Planned {
            week_start: self.week_start?,
            weekday: self.lesson_day?,
            period: self.lesson_slot?,
            periods: self.lesson_periods?,
            subject: self.lesson_subject.as_deref()?,
        };
        let change = self.change_cancelled.map(|cancelled| Change {
            weekday: self.change_day.as_deref(),
            period: self.change_slot,
            periods: self.change_periods,
            subject: self.change_subject.as_deref(),
            room: self.change_room.as_deref(),
            cancelled,
        });
        LessonChange::of(planned, change)
    }

    /// `None` for a change to a lesson that already took place.
    fn body(&self) -> Option<Cow<'_, str>> {
        if let Some(announcement) = &self.announcement {
            return Some(Cow::Borrowed(announcement));
        }
        let language = Locale::from_stored(self.language.as_deref());
        let (Some(lesson), Some(now)) = (self.lesson_change(), self.group_now) else {
            return Some(Cow::Borrowed(schedule_message(language)));
        };
        let config = self
            .schedule_config
            .clone()
            .map(ScheduleConfigDto::from_stored)
            .unwrap_or_default();
        if lesson.is_over(now, &config) {
            return None;
        }
        Some(Cow::Owned(lesson.message(language, now.date())))
    }
}

impl Worker {
    async fn batch(&self) -> Result<bool, sqlx::Error> {
        // A lease recovers a batch after a restart. No database connection
        // stays checked out while a provider is answering.
        let deliveries = sqlx::query_as!(
            Delivery,
            r#"WITH published AS (
                UPDATE system_announcements SET push_pending = false
                WHERE push_pending AND starts_at <= now()
                RETURNING id, created_by, starts_at, ends_at
            ), queued AS (
                INSERT INTO push_deliveries (session_id, system_id)
                SELECT d.session_id, s.id FROM published s CROSS JOIN push_devices d
                JOIN users u ON u.id = d.user_id
                WHERE s.created_by IS DISTINCT FROM d.user_id
                  AND wants_push(u.preferences, 'announcements')
                  AND s.starts_at > now() - interval '1 hour'
                  AND (s.ends_at IS NULL OR s.ends_at > now())
                  AND d.renewed_at > now() - interval '30 days'
            ), claimed AS (
                UPDATE push_deliveries SET attempts = attempts + 1,
                    due_at = now() + interval '1 minute' * (1 << LEAST(attempts, 4))
                WHERE id IN (SELECT id FROM push_deliveries WHERE due_at <= now()
                             ORDER BY due_at LIMIT 32 FOR UPDATE SKIP LOCKED)
                RETURNING id, attempts, created_at, tenant_id, announcement_id, lesson_id, week_start
            )
            SELECT q.id AS "id!", t.session_id AS "session_id!", t.registration AS "registration!",
                   t.title AS "title!", t.announcement, t.language,
                   (t.eligible AND q.attempts <= 5 AND q.created_at > now() - interval '1 hour') AS "eligible!",
                   q.tenant_id AS group_id, avatar.public_id AS "group_avatar?",
                   q.announcement_id, q.week_start,
                   l.day AS "lesson_day?", l.slot AS "lesson_slot?", l.duration AS "lesson_periods?",
                   CASE WHEN l.is_dalton THEN 'dalton' ELSE subject.name END AS "lesson_subject?",
                   change.day AS "change_day?", change.slot AS "change_slot?",
                   change.duration AS "change_periods?",
                   change.subject AS "change_subject?", change.room AS "change_room?",
                   change.cancelled AS "change_cancelled?",
                   now() AT TIME ZONE g.time_zone AS "group_now?",
                   g.schedule_config AS "schedule_config?"
            FROM claimed q JOIN push_targets t ON t.id = q.id
            LEFT JOIN groups target ON target.id = q.tenant_id
            LEFT JOIN assets avatar ON avatar.id = target.avatar_id
            LEFT JOIN schedules l ON l.id = q.lesson_id AND l.tenant_id = q.tenant_id
            LEFT JOIN groups g ON g.id = l.tenant_id
            LEFT JOIN subjects subject ON subject.id = l.subject_id
            LEFT JOIN schedule_subs change
                   ON change.lesson_id = l.id AND change.week_start = q.week_start"#
        )
        .fetch_all(&self.db)
        .await?;
        if deliveries.is_empty() {
            return Ok(false);
        }
        let completed: Vec<_> = stream::iter(deliveries)
            .map(|job| self.deliver(job))
            .buffer_unordered(16)
            .filter_map(std::future::ready)
            .collect()
            .await;
        sqlx::query!("DELETE FROM push_deliveries WHERE id = ANY($1)", &completed)
            .execute(&self.db)
            .await?;
        Ok(true)
    }

    async fn deliver(&self, job: Delivery) -> Option<i64> {
        if !job.eligible {
            return Some(job.id);
        }
        let device = self
            .key
            .open(&job.registration)
            .and_then(|bytes| serde_json::from_slice::<PushRegistration>(&bytes).ok());
        let Some(device) = device else {
            return Some(job.id);
        };
        let Some(body) = job.body() else {
            return Some(job.id);
        };
        let alert = Alert {
            title: &job.title,
            body: &body,
            target: Target::of(job.group_id, job.announcement_id),
            image: job.group_avatar.as_deref().map(|avatar| {
                self.cloudinary
                    .image_url(avatar, ImageDelivery::NotificationAvatar)
            }),
        };
        let Some(sealed) = encrypt(&device.key, alert) else {
            return Some(job.id);
        };
        match self.providers.send(&device, &sealed).await {
            Outcome::Done => (),
            Outcome::Retry => return None,
            Outcome::Unregistered => {
                // A late rejection must not delete a refreshed token.
                if let Err(error) = sqlx::query!(
                    "DELETE FROM push_devices WHERE session_id = $1 AND registration = $2",
                    job.session_id,
                    job.registration
                )
                .execute(&self.db)
                .await
                {
                    tracing::warn!(%error, "Cannot remove expired push device");
                }
            }
        }
        Some(job.id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn native_wire_format_is_padded_randomized_and_authenticated() {
        let key = BASE64_STANDARD.encode([7; 32]);
        let seal = |body| {
            encrypt(
                &key,
                Alert {
                    title: "Klasse",
                    body,
                    target: Target::of(Some(Uuid::nil()), None),
                    image: None,
                },
            )
            .unwrap()
        };
        let sealed = seal("Übung");
        assert_ne!(sealed, seal("Übung"));
        assert_eq!(sealed.len(), seal("a").len());
        let mut bytes = BASE64_STANDARD.decode(sealed).unwrap();
        let nonce = Nonce::from(<[u8; 12]>::try_from(&bytes[..12]).unwrap());
        let cipher = Aes256Gcm::new_from_slice(&[7; 32]).unwrap();
        let plain = cipher.decrypt(&nonce, &bytes[12..]).unwrap();
        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(&plain).unwrap()["body"],
            "Übung"
        );
        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(&plain).unwrap()["target"]["view"],
            "schedule"
        );
        bytes[12] ^= 1;
        assert!(cipher.decrypt(&nonce, &bytes[12..]).is_err());
    }

    #[test]
    fn a_post_too_long_for_its_picture_arrives_without_it() {
        let key = BASE64_STANDARD.encode([7; 32]);
        let open = |sealed: String| {
            let bytes = BASE64_STANDARD.decode(sealed).unwrap();
            let nonce = Nonce::from(<[u8; 12]>::try_from(&bytes[..12]).unwrap());
            let cipher = Aes256Gcm::new_from_slice(&[7; 32]).unwrap();
            let plain = cipher.decrypt(&nonce, &bytes[12..]).unwrap();
            serde_json::from_slice::<serde_json::Value>(&plain).unwrap()
        };
        let alert = |body| Alert {
            title: "Klasse",
            body,
            target: Target::of(Some(Uuid::nil()), None),
            image: Some("https://res.cloudinary.com/cloud/image/upload/avatar".to_owned()),
        };
        let short = open(encrypt(&key, alert("Übung")).unwrap());
        assert_eq!(
            short["image"],
            "https://res.cloudinary.com/cloud/image/upload/avatar"
        );
        let long = "ü".repeat(950);
        let sealed = open(encrypt(&key, alert(&long)).unwrap());
        assert_eq!(sealed["body"], long.as_str());
        assert!(sealed.get("image").is_none());
        assert!(encrypt(&key, alert(&"ü".repeat(1100))).is_none());
    }

    #[test]
    fn a_tap_opens_the_group_announcement_or_schedule_and_nothing_for_the_platform() {
        let group = Uuid::from_u128(1);
        let announcement = Uuid::from_u128(2);
        assert_eq!(
            serde_json::to_value(Target::of(Some(group), Some(announcement))).unwrap(),
            serde_json::json!({
                "view": "announcement",
                "group": group,
                "announcement": announcement,
            })
        );
        assert_eq!(
            serde_json::to_value(Target::of(Some(group), None)).unwrap(),
            serde_json::json!({ "view": "schedule", "group": group })
        );
        assert_eq!(Target::of(None, None), None);
    }
}
