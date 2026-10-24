//! OpenHolidays' answers, kept in memory and in the database. A kept answer is
//! served at once, even right after a deploy. Once it is a day old, the next
//! ask refreshes it in the background, so nobody waits on OpenHolidays for a
//! question it answered before, while newly published holidays still arrive
//! within a day.

use super::{OpenHolidays, OpenHolidaysError};
use chrono::{DateTime, TimeDelta, Utc};
use serde::{Serialize, de::DeserializeOwned};
use sqlx::PgPool;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, PoisonError},
};

const REFRESH_AFTER: TimeDelta = TimeDelta::days(1);
/// After a failed refresh, the kept answer is served this long before the
/// next try, so an outage costs one request to OpenHolidays per question at a
/// time, not one per ask.
const RETRY_AFTER: TimeDelta = TimeDelta::minutes(10);

/// A question for OpenHolidays, named by a key that is unique across all of
/// them.
pub(super) trait Ask: Clone + Send + Sync + 'static {
    type Answer: Serialize + DeserializeOwned + Send + Sync + 'static;

    fn key(&self) -> String;

    fn kept(client: &OpenHolidays) -> &KeptAnswers<Self::Answer>;

    fn fetch(
        &self,
        client: &OpenHolidays,
    ) -> impl Future<Output = Result<Self::Answer, reqwest::Error>> + Send;
}

struct Kept<V> {
    answer: Arc<V>,
    refresh_at: DateTime<Utc>,
}

/// The answers to one kind of question.
pub(super) struct KeptAnswers<V> {
    memory: Mutex<HashMap<String, Kept<V>>>,
    /// Held while a key's answer is fetched, so asks at the same time share
    /// one fetch and a refresh never runs twice.
    fetching: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
}

impl<V> KeptAnswers<V> {
    pub(super) fn new() -> Self {
        Self {
            memory: Mutex::default(),
            fetching: Mutex::default(),
        }
    }

    /// The answer in memory, and whether it is due for a refresh.
    fn in_memory(&self, key: &str) -> Option<(Arc<V>, bool)> {
        self.memory
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(key)
            .map(|kept| (Arc::clone(&kept.answer), kept.refresh_at <= Utc::now()))
    }

    fn remember(&self, key: &str, answer: Arc<V>, fetched_at: DateTime<Utc>) {
        self.memory
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(
                key.to_owned(),
                Kept {
                    answer,
                    refresh_at: fetched_at + REFRESH_AFTER,
                },
            );
    }

    fn postpone_refresh(&self, key: &str) {
        if let Some(kept) = self
            .memory
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get_mut(key)
        {
            kept.refresh_at = Utc::now() + RETRY_AFTER;
        }
    }

    fn fetch_lock(&self, key: &str) -> Arc<tokio::sync::Mutex<()>> {
        Arc::clone(
            self.fetching
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .entry(key.to_owned())
                .or_default(),
        )
    }
}

impl OpenHolidays {
    pub(super) async fn answer<A: Ask>(&self, ask: A) -> Result<Arc<A::Answer>, OpenHolidaysError> {
        let kept = A::kept(self);
        let key = ask.key();
        if let Some(answer) = self.answer_in_memory(&ask, &key) {
            return Ok(answer);
        }

        let lock = kept.fetch_lock(&key);
        let fetching = lock.lock().await;
        // Another ask may have fetched it while this one waited.
        if let Some((answer, _)) = kept.in_memory(&key) {
            return Ok(answer);
        }

        if let Some((answer, fetched_at)) = load(&self.0.db, &key).await? {
            kept.remember(&key, Arc::clone(&answer), fetched_at);
            drop(fetching);
            if fetched_at + REFRESH_AFTER <= Utc::now() {
                self.refresh_in_background(ask, key);
            }
            return Ok(answer);
        }

        let answer = Arc::new(ask.fetch(self).await?);
        self.keep(kept, &key, Arc::clone(&answer)).await;
        Ok(answer)
    }

    /// Refreshes a due answer in the background while serving it.
    fn answer_in_memory<A: Ask>(&self, ask: &A, key: &str) -> Option<Arc<A::Answer>> {
        let (answer, due) = A::kept(self).in_memory(key)?;
        if due {
            self.refresh_in_background(ask.clone(), key.to_owned());
        }
        Some(answer)
    }

    fn refresh_in_background<A: Ask>(&self, ask: A, key: String) {
        let Ok(fetching) = A::kept(self).fetch_lock(&key).try_lock_owned() else {
            return;
        };
        let client = self.clone();
        tokio::spawn(async move {
            let _fetching = fetching;
            match ask.fetch(&client).await {
                Ok(answer) => client.keep(A::kept(&client), &key, Arc::new(answer)).await,
                Err(err) => {
                    tracing::warn!("OpenHolidays could not refresh {key}: {err}");
                    A::kept(&client).postpone_refresh(&key);
                }
            }
        });
    }

    /// A failed save only costs one more fetch after the next restart.
    async fn keep<V: Serialize>(&self, kept: &KeptAnswers<V>, key: &str, answer: Arc<V>) {
        let fetched_at = Utc::now();
        let stored = serde_json::to_value(&*answer);
        kept.remember(key, answer, fetched_at);

        let saved = match stored {
            Ok(stored) => sqlx::query!(
                r#"INSERT INTO open_holidays_answers (key, answer, fetched_at)
                   VALUES ($1, $2, $3)
                   ON CONFLICT (key) DO UPDATE
                   SET answer = EXCLUDED.answer, fetched_at = EXCLUDED.fetched_at"#,
                key,
                stored,
                fetched_at
            )
            .execute(&self.0.db)
            .await
            .map(|_| ())
            .map_err(|err| err.to_string()),
            Err(err) => Err(err.to_string()),
        };
        if let Err(err) = saved {
            tracing::warn!("Could not keep the OpenHolidays answer {key}: {err}");
        }
    }
}

/// An answer kept by a server whose types read it differently counts as none,
/// so it is fetched again in the current shape.
async fn load<V: DeserializeOwned>(
    db: &PgPool,
    key: &str,
) -> Result<Option<(Arc<V>, DateTime<Utc>)>, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT answer, fetched_at FROM open_holidays_answers WHERE key = $1"#,
        key
    )
    .fetch_optional(db)
    .await?;

    Ok(row.and_then(|row| {
        serde_json::from_value(row.answer)
            .ok()
            .map(|answer| (Arc::new(answer), row.fetched_at))
    }))
}
