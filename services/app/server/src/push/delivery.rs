use super::{
    PushRegistration,
    providers::{Outcome, Providers},
    registration_key,
};
use crate::{
    common::{locale::Locale, sealed::SealingKey},
    state::AppState,
};
use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use futures_util::{StreamExt, stream};
use serde::Serialize;
use sqlx::PgPool;
use std::time::Duration;
use uuid::Uuid;

#[derive(Serialize)]
struct Alert<'a> {
    title: &'a str,
    body: &'a str,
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

/// CryptoKit's combined representation: nonce, ciphertext, authentication tag.
/// Pad both kinds of alert to the same size to conceal the length of the post.
fn encrypt(key: &str, alert: Alert<'_>) -> Option<String> {
    let cipher = Aes256Gcm::new_from_slice(&BASE64_STANDARD.decode(key).ok()?).ok()?;
    let mut bytes = serde_json::to_vec(&alert).ok()?;
    if bytes.len() > 2048 {
        return None;
    }
    bytes.resize(2048, b' ');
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
                WHERE s.created_by IS DISTINCT FROM d.user_id
                  AND s.starts_at > now() - interval '1 hour'
                  AND (s.ends_at IS NULL OR s.ends_at > now())
                  AND d.renewed_at > now() - interval '30 days'
            ), claimed AS (
                UPDATE push_deliveries SET attempts = attempts + 1,
                    due_at = now() + interval '1 minute' * (1 << LEAST(attempts, 4))
                WHERE id IN (SELECT id FROM push_deliveries WHERE due_at <= now()
                             ORDER BY due_at LIMIT 32 FOR UPDATE SKIP LOCKED)
                RETURNING id, attempts, created_at
            )
            SELECT q.id, t.session_id AS "session_id!", t.registration AS "registration!",
                   t.title AS "title!", t.announcement, t.language,
                   (t.eligible AND q.attempts <= 5 AND q.created_at > now() - interval '1 hour') AS "eligible!"
            FROM claimed q JOIN push_targets t ON t.id = q.id"#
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
        let alert = Alert {
            title: &job.title,
            body: job
                .announcement
                .as_deref()
                .unwrap_or_else(|| schedule_message(Locale::from_stored(job.language.as_deref()))),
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
        bytes[12] ^= 1;
        assert!(cipher.decrypt(&nonce, &bytes[12..]).is_err());
    }
}
