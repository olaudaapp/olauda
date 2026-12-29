use super::{
    PushRegistration,
    lesson_change::{Change, LessonChange, Planned, Wording, later_wordings, midnight, when},
    providers::{LONGEST_STORAGE, Outcome, Providers},
    registration_key,
};
use crate::{
    common::{
        cloudinary::{Cloudinary, Delivery as ImageDelivery},
        locale::Locale,
        sealed::SealingKey,
    },
    error::AppResult,
    schedule::{service::ScheduleService, timetable::Timetables},
    state::AppState,
};
use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use chrono::{DateTime, Days, NaiveDate, NaiveDateTime, TimeDelta, Utc};
use futures_util::{StreamExt, stream};
use serde::Serialize;
use sqlx::PgPool;
use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};
use uuid::Uuid;

#[derive(Serialize)]
struct Alert<'a> {
    title: &'a str,
    body: &'a str,
    /// What the app shows instead of the body on a later day.
    #[serde(skip_serializing_if = "<[_]>::is_empty")]
    later: &'a [Wording],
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

/// For a schedule that takes the place of today's on a day ahead.
fn next_schedule_message(language: Locale, starts_on: NaiveDate, today: NaiveDate) -> String {
    let when = when(language, starts_on, today);
    match language {
        Locale::De => format!("Dein Stundenplan ändert sich {when}."),
        Locale::En => format!("Your schedule changes {when}."),
        Locale::Es => format!("Tu horario cambia {when}."),
        Locale::Fr => format!("Ton emploi du temps change {when}."),
        Locale::Tr => format!("Ders programın {when} değişiyor."),
    }
}

/// How long an offline phone still gets a notification without a moment of its
/// own: long enough for a night, short enough that a "tomorrow" somebody wrote
/// isn't read days later. The app shows all of them anyway.
const GENERAL_LIFETIME: TimeDelta = TimeDelta::hours(24);

/// When a notification stops being worth delivering.
#[derive(Debug, PartialEq)]
enum Expiry {
    At(DateTime<Utc>),
    /// In the group's time zone, whose rules the database knows.
    InGroup(NaiveDateTime),
}

/// What a notification says and until when.
struct Message {
    body: String,
    later: Vec<Wording>,
    expires: Expiry,
}

impl Message {
    /// One that says how far a day is, for as long as that helps.
    fn until(
        expires: NaiveDateTime,
        now: NaiveDateTime,
        body_on: impl Fn(NaiveDate) -> String,
    ) -> Self {
        let expires = expires.min(now + LONGEST_STORAGE);
        Self {
            body: body_on(now.date()),
            later: later_wordings(now.date(), expires, body_on),
            expires: Expiry::InGroup(expires),
        }
    }

    /// Leaves out the last wording and expires before the day it is for: an
    /// outdated text must not arrive. `false` when only the body is left.
    fn shorten(&mut self) -> bool {
        let Some(last) = self.later.pop() else {
            return false;
        };
        self.expires = Expiry::InGroup(midnight(last.from));
        true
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
    schedules: ScheduleService,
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
        schedules: ScheduleService::from_state(state),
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
    /// The end of one of Olauda's own announcements.
    announcement_ends_at: Option<DateTime<Utc>>,
    /// The first day of a schedule that was still ahead.
    timetable_starts_on: Option<NaiveDate>,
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
    /// The group's wall-clock time.
    group_now: Option<NaiveDateTime>,
    time_zone: Option<String>,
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

    /// The first day of a schedule still ahead, in the group's time.
    fn next_schedule(&self) -> Option<NaiveDate> {
        let today = self.group_now?.date();
        self.timetable_starts_on.filter(|day| *day > today)
    }

    /// `None` for a change to a lesson that already took place. `timetables`
    /// are the group's, without which no lesson has times.
    fn message(&self, now: DateTime<Utc>, timetables: Option<&Timetables>) -> Option<Message> {
        let language = Locale::from_stored(self.language.as_deref());
        if let (Some(lesson), Some(group_now), Some(timetables)) =
            (self.lesson_change(), self.group_now, timetables)
        {
            let expires = lesson.expires(group_now, timetables)?;
            return Some(Message::until(expires, group_now, |today| {
                lesson.message(language, today)
            }));
        }
        if let (Some(starts_on), Some(group_now)) = (self.next_schedule(), self.group_now) {
            let its_first_day_is_over = midnight(starts_on + Days::new(1));
            return Some(Message::until(its_first_day_is_over, group_now, |today| {
                next_schedule_message(language, starts_on, today)
            }));
        }
        let body = self.announcement.as_deref();
        let expires = now + GENERAL_LIFETIME;
        Some(Message {
            body: body.unwrap_or(schedule_message(language)).to_owned(),
            later: Vec::new(),
            expires: Expiry::At(
                self.announcement_ends_at
                    .map_or(expires, |ends| ends.min(expires)),
            ),
        })
    }
}

impl Worker {
    async fn batch(&self) -> AppResult<bool> {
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
                RETURNING id, attempts, created_at, tenant_id, system_id, announcement_id,
                          lesson_id, week_start, timetable_starts_on
            )
            SELECT q.id AS "id!", t.session_id AS "session_id!", t.registration AS "registration!",
                   t.title AS "title!", t.announcement, t.language,
                   (t.eligible AND q.attempts <= 5 AND q.created_at > now() - interval '1 hour') AS "eligible!",
                   q.tenant_id AS group_id, avatar.public_id AS "group_avatar?",
                   q.announcement_id, system.ends_at AS "announcement_ends_at?",
                   q.timetable_starts_on, q.week_start,
                   l.day AS "lesson_day?", planned.slot AS "lesson_slot?",
                   planned.duration AS "lesson_periods?",
                   CASE WHEN l.is_dalton THEN 'dalton' ELSE subject.name END AS "lesson_subject?",
                   change.day AS "change_day?", change.slot AS "change_slot?",
                   change.duration AS "change_periods?",
                   change.subject AS "change_subject?", change.room AS "change_room?",
                   change.cancelled AS "change_cancelled?",
                   now() AT TIME ZONE target.time_zone AS "group_now?",
                   target.time_zone AS "time_zone?"
            FROM claimed q JOIN push_targets t ON t.id = q.id
            LEFT JOIN groups target ON target.id = q.tenant_id
            LEFT JOIN system_announcements system ON system.id = q.system_id
            LEFT JOIN assets avatar ON avatar.id = target.avatar_id
            LEFT JOIN lessons l ON l.id = q.lesson_id AND l.tenant_id = q.tenant_id
            LEFT JOIN timetable_lessons planned
                   ON planned.lesson_id = l.id
                   AND planned.timetable_id = timetable_on(l.tenant_id, q.week_start + l.day - 1)
            LEFT JOIN subjects subject ON subject.id = l.subject_id
            LEFT JOIN schedule_subs change
                   ON change.lesson_id = l.id AND change.week_start = q.week_start"#
        )
        .fetch_all(&self.db)
        .await?;
        if deliveries.is_empty() {
            return Ok(false);
        }
        let groups: HashSet<Uuid> = deliveries
            .iter()
            .filter(|job| job.week_start.is_some())
            .filter_map(|job| job.group_id)
            .collect();
        let mut timetables = HashMap::new();
        for group in groups {
            timetables.insert(group, self.schedules.timetables(group).await?);
        }
        let timetables = &timetables;
        let completed: Vec<_> = stream::iter(deliveries)
            .map(|job| {
                let timetables = job.group_id.and_then(|group| timetables.get(&group));
                self.deliver(job, timetables)
            })
            .buffer_unordered(16)
            .filter_map(std::future::ready)
            .collect()
            .await;
        sqlx::query!("DELETE FROM push_deliveries WHERE id = ANY($1)", &completed)
            .execute(&self.db)
            .await?;
        Ok(true)
    }

    async fn moment(
        &self,
        expiry: Expiry,
        time_zone: Option<&str>,
    ) -> Result<DateTime<Utc>, sqlx::Error> {
        match expiry {
            Expiry::At(moment) => Ok(moment),
            Expiry::InGroup(local) => {
                sqlx::query_scalar!(
                    r#"SELECT ($1::timestamp AT TIME ZONE $2) AS "at!""#,
                    local,
                    time_zone
                )
                .fetch_one(&self.db)
                .await
            }
        }
    }

    async fn deliver(&self, job: Delivery, timetables: Option<&Timetables>) -> Option<i64> {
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
        let Some(mut message) = job.message(Utc::now(), timetables) else {
            return Some(job.id);
        };
        if !device.rewords {
            while message.shorten() {}
        }
        let sealed = loop {
            let alert = Alert {
                title: &job.title,
                body: &message.body,
                later: &message.later,
                target: Target::of(job.group_id, job.announcement_id),
                image: job.group_avatar.as_deref().map(|avatar| {
                    self.cloudinary
                        .image_url(avatar, ImageDelivery::NotificationAvatar)
                }),
            };
            if let Some(sealed) = encrypt(&device.key, alert) {
                break sealed;
            }
            if !message.shorten() {
                return Some(job.id);
            }
        };
        let expires = match self.moment(message.expires, job.time_zone.as_deref()).await {
            Ok(expires) => expires,
            Err(error) => {
                tracing::warn!(%error, "Cannot tell when a notification expires");
                return None;
            }
        };
        if expires <= Utc::now() {
            return Some(job.id);
        }
        match self.providers.send(&device, &sealed, expires).await {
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
    use crate::{
        group::dto::ScheduleConfigDto,
        schedule::timetable::{Timetable, tests::timetable},
    };
    use chrono::TimeZone;

    /// A Wednesday, 18:00 in Berlin.
    fn evening() -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 16, 17, 0, 0).unwrap()
    }

    fn local(day: u32, hour: u32, minute: u32) -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2026, 12, day)
            .unwrap()
            .and_hms_opt(hour, minute, 0)
            .unwrap()
    }

    fn general() -> Delivery {
        Delivery {
            id: 1,
            session_id: Uuid::nil(),
            registration: String::new(),
            title: "Klasse".to_owned(),
            announcement: None,
            language: Some("en".to_owned()),
            eligible: true,
            group_id: Some(Uuid::nil()),
            group_avatar: None,
            announcement_id: None,
            announcement_ends_at: None,
            timetable_starts_on: None,
            week_start: None,
            lesson_day: None,
            lesson_slot: None,
            lesson_periods: None,
            lesson_subject: None,
            change_day: None,
            change_slot: None,
            change_periods: None,
            change_subject: None,
            change_room: None,
            change_cancelled: None,
            group_now: None,
            time_zone: None,
        }
    }

    /// Period 3 is from 9:30 to 10:15.
    fn timetables() -> Timetables {
        let timetable = Timetable {
            config: ScheduleConfigDto::default(),
            ..timetable(1, None)
        };
        Timetables::new(vec![timetable], None, Vec::new())
    }

    /// Period 3 of a weekday in the week of December 14.
    fn cancelled_lesson(weekday: i32, group_now: NaiveDateTime) -> Delivery {
        Delivery {
            week_start: NaiveDate::from_ymd_opt(2026, 12, 14),
            lesson_day: Some(weekday),
            lesson_slot: Some(3),
            lesson_periods: Some(1),
            lesson_subject: Some("math".to_owned()),
            change_cancelled: Some(true),
            group_now: Some(group_now),
            time_zone: Some("Europe/Berlin".to_owned()),
            ..general()
        }
    }

    fn moved_lesson(weekday: i32, to: &str, period: i32, group_now: NaiveDateTime) -> Delivery {
        Delivery {
            change_cancelled: Some(false),
            change_day: Some(to.to_owned()),
            change_slot: Some(period),
            ..cancelled_lesson(weekday, group_now)
        }
    }

    fn expiry(delivery: &Delivery) -> Option<Expiry> {
        delivery
            .message(evening(), Some(&timetables()))
            .map(|message| message.expires)
    }

    #[test]
    fn a_changed_lesson_is_announced_until_it_starts() {
        let at = |day, hour, minute| Some(Expiry::InGroup(local(day, hour, minute)));
        let tomorrow = cancelled_lesson(4, local(16, 18, 0));
        assert_eq!(expiry(&tomorrow), at(17, 9, 30));
        let in_minutes = cancelled_lesson(3, local(16, 9, 27));
        assert_eq!(expiry(&in_minutes), at(16, 9, 30));
        // While it runs, the change is news until it ends.
        let running = cancelled_lesson(3, local(16, 9, 40));
        assert_eq!(expiry(&running), at(16, 10, 15));
        let over = cancelled_lesson(3, local(16, 10, 15));
        assert_eq!(expiry(&over), None);
        let months_ahead = cancelled_lesson(4, local(16, 18, 0) - TimeDelta::days(90));
        assert_eq!(
            expiry(&months_ahead),
            Some(Expiry::InGroup(local(16, 18, 0) - TimeDelta::days(62)))
        );
    }

    #[test]
    fn a_moved_lesson_is_announced_until_the_earlier_start_still_ahead() {
        let at = |day, hour, minute| Some(Expiry::InGroup(local(day, hour, minute)));
        let now = local(15, 18, 0);
        assert_eq!(expiry(&moved_lesson(4, "5", 1, now)), at(17, 9, 30));
        assert_eq!(expiry(&moved_lesson(5, "4", 1, now)), at(17, 8, 0));
        assert_eq!(expiry(&moved_lesson(1, "5", 1, now)), at(18, 8, 0));
    }

    #[test]
    fn other_notifications_last_a_day_and_never_beyond_the_announcements_end() {
        let in_hours = |hours| Some(Expiry::At(evening() + TimeDelta::hours(hours)));
        assert_eq!(expiry(&general()), in_hours(24));
        let announcement = |ends_in: Option<i64>| Delivery {
            announcement: Some("Text".to_owned()),
            announcement_ends_at: ends_in.map(|hours| evening() + TimeDelta::hours(hours)),
            ..general()
        };
        assert_eq!(expiry(&announcement(None)), in_hours(24));
        assert_eq!(expiry(&announcement(Some(2))), in_hours(2));
        assert_eq!(expiry(&announcement(Some(72))), in_hours(24));
    }

    #[test]
    fn a_new_schedule_is_announced_until_its_first_day_is_over() {
        let starting = |day, group_now| {
            Delivery {
                timetable_starts_on: NaiveDate::from_ymd_opt(2026, 12, day),
                group_now: Some(group_now),
                ..general()
            }
            .message(evening(), None)
            .unwrap()
        };

        let on_monday = starting(21, local(16, 18, 0));
        assert_eq!(on_monday.body, "Your schedule changes on Monday.");
        assert_eq!(on_monday.expires, Expiry::InGroup(local(22, 0, 0)));
        assert_eq!(
            serde_json::to_value(&on_monday.later).unwrap(),
            serde_json::json!([
                { "from": "2026-12-20", "body": "Your schedule changes tomorrow." },
                { "from": "2026-12-21", "body": "Your schedule changes today." },
            ])
        );

        // Delivered only after it started, it is news like any other.
        let started = starting(21, local(21, 7, 0));
        assert_eq!(started.body, "Your schedule changed.");
        assert!(started.later.is_empty());
    }

    #[test]
    fn without_the_wording_of_a_later_day_it_expires_before_that_day() {
        let mut message = cancelled_lesson(5, local(16, 18, 0))
            .message(evening(), Some(&timetables()))
            .unwrap();
        assert_eq!(message.body, "Math on Friday (period 3) is canceled.");
        assert_eq!(
            serde_json::to_value(&message.later).unwrap(),
            serde_json::json!([
                { "from": "2026-12-17", "body": "Math tomorrow (period 3) is canceled." },
                { "from": "2026-12-18", "body": "Math today (period 3) is canceled." },
            ])
        );
        assert!(message.shorten());
        assert_eq!(message.expires, Expiry::InGroup(local(18, 0, 0)));
        assert!(message.shorten());
        assert_eq!(message.expires, Expiry::InGroup(local(17, 0, 0)));
        assert!(!message.shorten());
        assert_eq!(message.expires, Expiry::InGroup(local(17, 0, 0)));
        assert_eq!(message.body, "Math on Friday (period 3) is canceled.");
    }

    #[test]
    fn native_wire_format_is_padded_randomized_and_authenticated() {
        let key = BASE64_STANDARD.encode([7; 32]);
        let seal = |body| {
            encrypt(
                &key,
                Alert {
                    title: "Klasse",
                    body,
                    later: &[],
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
            later: &[],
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
