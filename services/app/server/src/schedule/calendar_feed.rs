//! A member's schedule as a calendar feed: their lessons with each week's
//! changes, and the group's school holidays, for the calendar app they
//! subscribe with. Calendar apps fetch it without signing in, so the secret in its link
//! is the only credential, and the feed answers only while the member could
//! open the schedule in the app.

use super::{
    dto::{CalendarFeedDto, LessonDto, SubstitutionDto},
    ical::{Calendar, Event, EventTime},
    personal::PersonalTimetable,
    service::ScheduleService,
    timetable::{DayLesson, lesson_span, lessons_on, monday_of, weeks_between},
};
use crate::{
    agents::subject_names::SubjectNames,
    common::{
        locale::Locale, open_holidays::HolidayKind, school_week::AbWeeks, sealed::SealingKey,
    },
    error::{AppError, AppResult},
    group::dto::ScheduleConfigDto,
    holidays::{dto::HolidayDto, service::HolidayService},
    realtime::event::{GroupTopic, Notice, publish},
    state::AppState,
};
use chrono::{DateTime, Datelike, Days, NaiveDate, NaiveDateTime, Utc};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use std::{collections::BTreeSet, str::FromStr};
use uuid::Uuid;

const TOKEN_BYTES: usize = 32;
const FILE_EXTENSION: &str = ".ics";

/// The weeks before this one the feed still lists, so the recent past stays
/// in the calendar.
const PAST_WEEKS: u64 = 4;
/// The weeks from this one on the feed lists. Changes are rarely known that
/// far ahead, so later weeks follow the regular timetable.
const COMING_WEEKS: u64 = 12;

/// The secret of a feed's link. Malformed input is turned away before it
/// reaches the database, with the same answer as an unknown one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeedToken(String);

impl FeedToken {
    fn generate() -> Self {
        Self(hex::encode(rand::random::<[u8; TOKEN_BYTES]>()))
    }

    /// The token is looked up by its digest, so the database's comparison
    /// takes no time that depends on how much of a guess was right, and a
    /// copy of the database holds no working link.
    fn digest(&self) -> String {
        hex::encode(Sha256::digest(self.0.as_bytes()))
    }

    /// The token from the last segment of the feed's path, `<token>.ics`.
    pub fn from_file_name(file_name: &str) -> AppResult<Self> {
        file_name
            .strip_suffix(FILE_EXTENSION)
            .ok_or_else(feed_not_found)?
            .parse()
    }
}

impl FromStr for FeedToken {
    type Err = AppError;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let well_formed = raw.len() == TOKEN_BYTES * 2
            && raw.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
        if well_formed {
            Ok(Self(raw.to_owned()))
        } else {
            Err(feed_not_found())
        }
    }
}

fn feed_not_found() -> AppError {
    AppError::not_found("Calendar feed not found.")
}

/// Whose feed a link opens, while they may still read the group's schedule.
struct Subscriber {
    user_id: Uuid,
    tenant_id: Uuid,
    group_name: String,
    time_zone: String,
    schedule_config: ScheduleConfigDto,
    locale: Locale,
    today: NaiveDate,
}

pub struct CalendarFeedService {
    db: PgPool,
    sealing: SealingKey,
    api_origin: String,
}

impl CalendarFeedService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            sealing: s.calendar_feeds.clone(),
            api_origin: s.config.api_origin.clone(),
        }
    }

    /// The member's feed for the group, if they have one.
    pub async fn get(&self, tenant_id: Uuid, user_id: Uuid) -> AppResult<CalendarFeedDto> {
        let sealed = sqlx::query_scalar!(
            r#"SELECT token_sealed FROM calendar_feeds WHERE tenant_id = $1 AND user_id = $2"#,
            tenant_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?;

        let token = sealed
            .and_then(|sealed| self.sealing.open(&sealed))
            .and_then(|bytes| String::from_utf8(bytes).ok())
            .and_then(|raw| raw.parse::<FeedToken>().ok());
        Ok(CalendarFeedDto {
            url: token.map(|token| self.url_of(&token)),
        })
    }

    /// Gives the member a new link; the one before stops working.
    pub async fn renew(&self, tenant_id: Uuid, user_id: Uuid) -> AppResult<CalendarFeedDto> {
        let token = FeedToken::generate();
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"INSERT INTO calendar_feeds (tenant_id, user_id, token_hash, token_sealed)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (tenant_id, user_id) DO UPDATE
               SET token_hash = EXCLUDED.token_hash,
                   token_sealed = EXCLUDED.token_sealed,
                   created_at = now()"#,
            tenant_id,
            user_id,
            token.digest(),
            self.sealing.seal(token.0.as_bytes())
        )
        .execute(&mut *tx)
        .await?;

        publish(
            &mut *tx,
            [Notice::member(user_id, tenant_id, GroupTopic::CalendarFeed)],
        )
        .await?;
        tx.commit().await?;

        Ok(CalendarFeedDto {
            url: Some(self.url_of(&token)),
        })
    }

    /// Ends the member's feed; calendar apps subscribed to it stop updating.
    pub async fn remove(&self, tenant_id: Uuid, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        sqlx::query!(
            r#"DELETE FROM calendar_feeds WHERE tenant_id = $1 AND user_id = $2"#,
            tenant_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        publish(
            &mut *tx,
            [Notice::member(user_id, tenant_id, GroupTopic::CalendarFeed)],
        )
        .await?;
        tx.commit().await?;
        Ok(())
    }

    fn url_of(&self, token: &FeedToken) -> String {
        format!("{}/calendar/{}{FILE_EXTENSION}", self.api_origin, token.0)
    }

    /// The feed a link opens, as an iCalendar file.
    pub async fn render(&self, state: &AppState, token: &FeedToken) -> AppResult<String> {
        let subscriber = self.subscriber(token).await?;
        let first = monday_of(subscriber.today) - Days::new(7 * PAST_WEEKS);
        let last = monday_of(subscriber.today) + Days::new(7 * COMING_WEEKS - 1);

        let schedules = ScheduleService::from_state(state);
        let (timetable, subs, holidays) = tokio::try_join!(
            schedules.member_timetable(subscriber.tenant_id, subscriber.user_id),
            schedules.get_subs(
                subscriber.tenant_id,
                weeks_between(monday_of(first), monday_of(last))
            ),
            holidays_between(state, subscriber.tenant_id, first, last),
        )?;

        let names = SubjectNames::new(subscriber.locale);
        let lessons = lessons_between(
            first,
            last,
            &timetable.lessons,
            timetable.ab_weeks.as_ref(),
            &subs,
            &holidays,
            &subscriber.schedule_config,
        );
        let starts_and_ends: Vec<NaiveDateTime> = lessons
            .iter()
            .flat_map(|lesson| [lesson.starts, lesson.ends])
            .collect();
        let instants = self.in_utc(&starts_and_ends, &subscriber.time_zone).await?;

        let host = self
            .api_origin
            .split_once("://")
            .map_or(self.api_origin.as_str(), |(_, host)| host);
        let mut events: Vec<Event> = lessons
            .iter()
            .zip(instants.as_chunks::<2>().0)
            .map(|(lesson, [starts, ends])| {
                lesson_event(
                    lesson,
                    (*starts, *ends),
                    &timetable,
                    names,
                    &subscriber,
                    host,
                )
            })
            .collect();
        events.extend(school_holiday_events(&holidays, subscriber.locale, host));

        Ok(Calendar {
            name: subscriber.group_name,
            time_zone: subscriber.time_zone,
            events,
        }
        .render(Utc::now()))
    }

    /// One round trip checks everything opening the group's schedule in the
    /// app would: membership, neither the account nor the group banned, and
    /// no shutdown. The account's superadmin role reaches nothing here.
    async fn subscriber(&self, token: &FeedToken) -> AppResult<Subscriber> {
        let row = sqlx::query!(
            r#"SELECT f.user_id, f.tenant_id, g.name, g.time_zone, g.schedule_config,
                      u.preferences->>'language' AS language,
                      (now() AT TIME ZONE g.time_zone)::date AS "today!"
               FROM calendar_feeds f
               JOIN groups g ON g.id = f.tenant_id
               JOIN users u ON u.id = f.user_id
               WHERE f.token_hash = $1
                 AND g.banned_at IS NULL
                 AND EXISTS (
                     SELECT 1 FROM user_roles ur
                     WHERE ur.user_id = f.user_id AND ur.tenant_id = f.tenant_id
                 )
                 AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = f.user_id)
                 AND NOT (SELECT shutdown FROM access_controls)"#,
            token.digest()
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(feed_not_found)?;

        Ok(Subscriber {
            user_id: row.user_id,
            tenant_id: row.tenant_id,
            group_name: row.name,
            time_zone: row.time_zone,
            schedule_config: ScheduleConfigDto::from_stored(row.schedule_config),
            locale: Locale::from_stored(row.language.as_deref()),
            today: row.today,
        })
    }

    /// The moments the group's wall-clock times stand for, in their order;
    /// the database knows every time zone's rules.
    async fn in_utc(
        &self,
        local: &[NaiveDateTime],
        time_zone: &str,
    ) -> AppResult<Vec<DateTime<Utc>>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT (t.local AT TIME ZONE $2) AS "at!"
               FROM unnest($1::timestamp[]) WITH ORDINALITY AS t(local, n)
               ORDER BY t.n"#,
            local,
            time_zone
        )
        .fetch_all(&self.db)
        .await?)
    }
}

/// The lesson as an event. Lessons of courses the member does not take,
/// listed because they look at the whole group's timetable, leave the time
/// free, as cancelled ones do.
fn lesson_event(
    lesson: &LessonOnDay<'_>,
    (starts, ends): (DateTime<Utc>, DateTime<Utc>),
    timetable: &PersonalTimetable,
    names: SubjectNames,
    subscriber: &Subscriber,
    host: &str,
) -> Event {
    let day_lesson = &lesson.lesson;
    Event {
        uid: format!(
            "{}-{}@{host}",
            day_lesson.lesson.id,
            lesson.date.format("%Y%m%d")
        ),
        when: EventTime::Timed { starts, ends },
        summary: lesson_summary(day_lesson, names, subscriber.locale)
            .unwrap_or_else(|| subscriber.group_name.clone()),
        location: day_lesson.room.map(str::to_owned),
        description: day_lesson
            .lesson
            .course_name
            .as_deref()
            .map(|course| names.course(course)),
        cancelled: day_lesson.cancelled,
        busy: !day_lesson.cancelled && timetable.attends(day_lesson.lesson),
    }
}

async fn holidays_between(
    state: &AppState,
    tenant_id: Uuid,
    first: NaiveDate,
    last: NaiveDate,
) -> AppResult<Vec<HolidayDto>> {
    let service = HolidayService::from_state(state);
    let years: BTreeSet<i32> = [first.year(), last.year()].into();
    let mut found: Vec<HolidayDto> = Vec::new();
    for year in years {
        for holiday in service.group_holidays(tenant_id, year).await? {
            // A run across the new year is listed in both years.
            let listed = found.iter().any(|known| {
                known.start_date == holiday.start_date
                    && known.end_date == holiday.end_date
                    && known.kind == holiday.kind
            });
            if !listed && holiday.start_date <= last && first <= holiday.end_date {
                found.push(holiday);
            }
        }
    }
    found.sort_by_key(|holiday| (holiday.start_date, holiday.end_date));
    Ok(found)
}

/// The school holidays as all-day events. Public holidays are left out:
/// calendar apps show them already, while lessons still skip them.
fn school_holiday_events(holidays: &[HolidayDto], locale: Locale, host: &str) -> Vec<Event> {
    holidays
        .iter()
        .filter(|holiday| holiday.kind == HolidayKind::School)
        // Their days name them, as no two are listed for the same days, so a
        // holiday keeps its UID while others enter and leave the window.
        .map(|holiday| Event {
            uid: format!(
                "holiday-{}-{}@{host}",
                holiday.start_date.format("%Y%m%d"),
                holiday.end_date.format("%Y%m%d")
            ),
            when: EventTime::AllDay {
                first: holiday.start_date,
                last: holiday.end_date,
            },
            summary: holiday.name.in_locale(locale).to_owned(),
            location: None,
            description: None,
            cancelled: false,
            busy: false,
        })
        .collect()
}

/// A lesson on one day, with its wall-clock times in the group's time zone.
struct LessonOnDay<'a> {
    date: NaiveDate,
    lesson: DayLesson<'a>,
    starts: NaiveDateTime,
    ends: NaiveDateTime,
}

/// The lessons from `first` to `last` as the app shows them, without those
/// on a holiday or of a period whose time is unknown.
fn lessons_between<'a>(
    first: NaiveDate,
    last: NaiveDate,
    lessons: &'a [LessonDto],
    ab_weeks: Option<&AbWeeks>,
    subs: &'a [SubstitutionDto],
    holidays: &[HolidayDto],
    config: &ScheduleConfigDto,
) -> Vec<LessonOnDay<'a>> {
    first
        .iter_days()
        .take_while(|date| *date <= last)
        .filter(|date| {
            !holidays
                .iter()
                .any(|holiday| holiday.start_date <= *date && *date <= holiday.end_date)
        })
        .flat_map(|date| {
            lessons_on(date, lessons, ab_weeks, subs)
                .into_iter()
                .filter_map(move |lesson| {
                    let (starts, ends) =
                        lesson_span(config, lesson.weekday, lesson.period, lesson.periods)?;
                    Some(LessonOnDay {
                        date,
                        starts: date.and_time(starts),
                        ends: date.and_time(ends),
                        lesson,
                    })
                })
        })
        .collect()
}

/// The lesson's subject as the app names it, a cancelled one marked as
/// such; `None` for a lesson without one.
fn lesson_summary(lesson: &DayLesson<'_>, names: SubjectNames, locale: Locale) -> Option<String> {
    let stored = if lesson.subject_changed || !lesson.lesson.is_dalton {
        lesson.subject?
    } else {
        "dalton"
    };
    let subject = names.subject(stored);
    Some(if lesson.cancelled {
        cancelled(locale, &subject)
    } else {
        subject
    })
}

/// The app's `schedule.cancelled` before the subject, held to it by a test.
fn cancelled(locale: Locale, subject: &str) -> String {
    match locale {
        Locale::De => format!("Fällt aus: {subject}"),
        Locale::En => format!("Canceled: {subject}"),
        Locale::Es => format!("Cancelada: {subject}"),
        Locale::Fr => format!("Annulé\u{a0}: {subject}"),
        Locale::Tr => format!("İptal edildi: {subject}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::holidays::dto::LocalizedNameDto;
    use chrono::NaiveTime;
    use std::collections::BTreeMap;

    fn config() -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 8,
            lesson_duration_mins: 45,
            breaks: BTreeMap::new(),
            day_breaks: BTreeMap::new(),
        }
    }

    fn lesson(id: u128, day: i32, slot: i32) -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(id),
            day,
            slot,
            duration: 1,
            room: None,
            subject_id: None,
            subject_name: Some("math".to_owned()),
            course_id: None,
            course_name: None,
            is_dalton: false,
            ab_week: None,
        }
    }

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn holiday(first: &str, last: &str) -> HolidayDto {
        holiday_of(HolidayKind::School, first, last)
    }

    fn holiday_of(kind: HolidayKind, first: &str, last: &str) -> HolidayDto {
        let name = || "Ferien".to_owned();
        HolidayDto {
            kind,
            start_date: date(first),
            end_date: date(last),
            name: LocalizedNameDto {
                de: name(),
                en: name(),
                es: name(),
                fr: name(),
                tr: name(),
            },
            added_by_group: false,
        }
    }

    #[test]
    fn tokens_parse_only_from_the_feeds_file_name() {
        let token = FeedToken::generate();
        let file_name = format!("{}.ics", token.0);
        assert_eq!(FeedToken::from_file_name(&file_name).unwrap(), token);

        for raw in [
            token.0.clone(),
            format!("{}.ical", token.0),
            format!("{}.ics", token.0.to_uppercase()),
            format!("{}a.ics", token.0),
            ".ics".to_owned(),
        ] {
            assert!(FeedToken::from_file_name(&raw).is_err(), "accepted {raw}");
        }
    }

    #[test]
    fn every_token_has_its_own_digest() {
        let (one, other) = (FeedToken::generate(), FeedToken::generate());
        assert_ne!(one, other);
        assert_ne!(one.digest(), other.digest());
        assert_eq!(one.digest().len(), 64);
    }

    #[test]
    fn lessons_take_place_on_school_days_outside_holidays() {
        let lessons = [lesson(1, 1, 1), lesson(2, 3, 2)];
        // Monday 2026-11-23 to Sunday 2026-12-06, the second Wednesday off.
        let holidays = [holiday("2026-12-02", "2026-12-02")];

        let found = lessons_between(
            date("2026-11-23"),
            date("2026-12-06"),
            &lessons,
            None,
            &[],
            &holidays,
            &config(),
        );
        let days: Vec<NaiveDate> = found.iter().map(|lesson| lesson.date).collect();
        assert_eq!(
            days,
            [date("2026-11-23"), date("2026-11-25"), date("2026-11-30")]
        );

        let time = |text| NaiveTime::parse_from_str(text, "%H:%M").unwrap();
        assert_eq!(found[1].starts, date("2026-11-25").and_time(time("08:45")));
        assert_eq!(found[1].ends, date("2026-11-25").and_time(time("09:30")));
    }

    #[test]
    fn only_school_holidays_become_events_while_lessons_skip_both() {
        let holidays = [
            holiday_of(HolidayKind::School, "2026-12-23", "2027-01-02"),
            holiday_of(HolidayKind::Public, "2026-11-25", "2026-11-25"),
        ];

        let events = school_holiday_events(&holidays, Locale::De, "olauda.com");
        assert_eq!(events.len(), 1);
        assert!(matches!(
            events[0].when,
            EventTime::AllDay { first, .. } if first == date("2026-12-23")
        ));

        let lessons = [lesson(1, 3, 1)];
        let found = lessons_between(
            date("2026-11-23"),
            date("2026-11-29"),
            &lessons,
            None,
            &[],
            &holidays,
            &config(),
        );
        assert!(found.is_empty());
    }

    #[test]
    fn a_holiday_keeps_its_uid_while_earlier_ones_leave_the_feed() {
        let christmas = || holiday("2026-12-21", "2027-01-02");
        let uids = |holidays: &[HolidayDto]| -> Vec<String> {
            school_holiday_events(holidays, Locale::De, "olauda.com")
                .into_iter()
                .map(|event| event.uid)
                .collect()
        };

        let before = uids(&[holiday("2026-10-12", "2026-10-24"), christmas()]);
        let after = uids(&[christmas()]);
        assert_eq!(before[1], after[0]);
        assert_eq!(after[0], "holiday-20261221-20270102@olauda.com");
    }

    #[test]
    fn a_cancelled_lesson_is_marked_in_the_readers_language() {
        let lessons = [lesson(1, 1, 1)];
        let subs = [SubstitutionDto {
            id: Uuid::new_v4(),
            lesson_id: Uuid::from_u128(1),
            course_id: None,
            week_start: date("2026-11-23"),
            day: None,
            slot: None,
            duration: None,
            subject: None,
            room: None,
            cancelled: true,
            created_at: DateTime::<Utc>::from_timestamp(0, 0).unwrap(),
        }];
        let day = lessons_on(date("2026-11-23"), &lessons, None, &subs);

        assert_eq!(
            lesson_summary(&day[0], SubjectNames::new(Locale::En), Locale::En).as_deref(),
            Some("Canceled: Math")
        );
        assert_eq!(
            lesson_summary(&day[0], SubjectNames::new(Locale::De), Locale::De).as_deref(),
            Some("Fällt aus: Mathe")
        );
    }

    #[test]
    fn a_dalton_lesson_is_named_dalton() {
        let mut dalton = lesson(1, 1, 1);
        dalton.is_dalton = true;
        dalton.subject_name = None;
        let lessons = [dalton];
        let day = lessons_on(date("2026-11-23"), &lessons, None, &[]);

        assert_eq!(
            lesson_summary(&day[0], SubjectNames::new(Locale::En), Locale::En).as_deref(),
            Some("Dalton")
        );
    }

    #[test]
    fn the_cancelled_mark_matches_the_apps() {
        fn cancelled_in(json: &str) -> String {
            let schedule: serde_json::Value = serde_json::from_str(json).unwrap();
            schedule["cancelled"].as_str().unwrap().to_owned()
        }
        let app_locales = [
            (
                Locale::De,
                include_str!("../../../client/src/i18n/locales/de/schedule.json"),
            ),
            (
                Locale::En,
                include_str!("../../../client/src/i18n/locales/en/schedule.json"),
            ),
            (
                Locale::Es,
                include_str!("../../../client/src/i18n/locales/es/schedule.json"),
            ),
            (
                Locale::Fr,
                include_str!("../../../client/src/i18n/locales/fr/schedule.json"),
            ),
            (
                Locale::Tr,
                include_str!("../../../client/src/i18n/locales/tr/schedule.json"),
            ),
        ];
        for (locale, json) in app_locales {
            let mark = cancelled_in(json);
            let summary = cancelled(locale, "X");
            assert!(
                summary.starts_with(&mark),
                "{locale:?}: {summary} vs {mark}"
            );
        }
    }
}
