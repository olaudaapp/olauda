//! Editing the group's schedule: its timetables, one after the other, which
//! of its weeks are A and B weeks, and the changes of single weeks.
//!
//! What a day was like stays as it was. A timetable changes from a day on by
//! a new one starting then; only a correction reaches into the past.

use super::{
    dto::{ReplaceScheduleDto, ScheduleLessonDto, ScheduleTimesDto},
    lesson_plan::{Fate, Identity, KnownLesson, PlannedLesson, Saving, plan_lessons},
};
use crate::{
    activity_log::record_activity,
    common::school_week::{AbWeek, AbWeeks, SchoolDays, is_weekday},
    error::{AppError, AppResult},
    notes::lesson_link,
    push,
    realtime::event::{GroupTopic, Notice, publish},
    schedule::{
        dto::{ScheduleConfigDto, ScheduleSubDto, ShortDayTimesDto, SubstitutionDto},
        service::load_timetables,
        timetable::{
            LESSON_MINS, MAX_BREAK_MINS, MAX_LESSONS, MAX_PERIODS, MAX_ROOM_CHARS, Timetable,
            Timetables, monday_of,
        },
    },
    state::AppState,
    suggestions,
};
use chrono::{Days, NaiveDate, NaiveTime};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::collections::{BTreeMap, HashMap, HashSet};
use uuid::Uuid;

const LESSON_OUTSIDE_WEEK: &str = "Every lesson must fit within the configured school week.";

/// A few a school year are plenty, and one a day would be a script.
const MAX_TIMETABLES: usize = 200;
/// How far from today a timetable can start. Tasks and changes are not kept
/// for longer than two years either.
const MAX_DAYS_BACK: u64 = 2 * 366;
const MAX_DAYS_AHEAD: u64 = 366;

pub struct ScheduleEditor {
    pub(super) db: PgPool,
}

/// The group's timetables while they are being changed.
struct LockedSchedule {
    today: NaiveDate,
    timetables: Timetables,
    dalton_enabled: bool,
    /// What it was before this change.
    revision: i32,
}

impl LockedSchedule {
    fn find(&self, id: Uuid) -> AppResult<&Timetable> {
        self.timetables
            .find(id)
            .ok_or_else(|| AppError::not_found("Timetable not found"))
    }

    fn current(&self) -> &Timetable {
        self.timetables.on(self.today)
    }

    /// Whether a timetable had days worth keeping before today. The group's
    /// first one covers all of them, but on the day it was entered nobody has
    /// gone by it yet.
    fn has_past(&self, timetable: &Timetable) -> bool {
        match timetable.starts_on {
            Some(first) => first < self.today,
            None => timetable.created_on < self.today,
        }
    }

    fn is_over(&self, timetable: &Timetable) -> bool {
        self.timetables
            .last_day_of(timetable.id)
            .is_some_and(|last| last < self.today)
    }

    /// Refuses a first day that would not leave every timetable its turn.
    fn ensure_fits_between(
        &self,
        starts_on: NaiveDate,
        previous: Option<&Timetable>,
        next: Option<&Timetable>,
    ) -> AppResult<()> {
        let after_previous = previous
            .and_then(|timetable| timetable.starts_on)
            .is_none_or(|first| first < starts_on);
        let before_next = next
            .and_then(|timetable| timetable.starts_on)
            .is_none_or(|first| starts_on < first);
        if !after_previous || !before_next {
            return Err(AppError::bad_request(
                "Another timetable is in effect on that day.",
            ));
        }
        let earliest = self.today - Days::new(MAX_DAYS_BACK);
        let latest = self.today + Days::new(MAX_DAYS_AHEAD);
        if starts_on < earliest || latest < starts_on {
            return Err(AppError::bad_request("The day is too far from today."));
        }
        Ok(())
    }

    /// The first day of the new timetable that saving `edited` makes; `None`
    /// for a correction of the timetable itself.
    fn first_day_of_new(
        &self,
        edited: &Timetable,
        dto: &ReplaceScheduleDto,
        has_lessons: bool,
    ) -> AppResult<Option<NaiveDate>> {
        let asked = match dto.timetable_id {
            Some(_) => dto.starts_on,
            // Native apps from before a schedule had a history know neither
            // field. What they save holds from today on.
            None => (has_lessons && self.has_past(edited)).then_some(self.today),
        };
        let Some(day) = asked.filter(|day| Some(*day) != edited.starts_on) else {
            return Ok(None);
        };
        let (_, next) = self.neighbours(edited.id);
        self.ensure_fits_between(day, Some(edited), next)?;
        if self.timetables.iter().len() >= MAX_TIMETABLES {
            return Err(AppError::bad_request("The group has too many timetables."));
        }
        Ok(Some(day))
    }

    /// Which weeks are A and B weeks, once a timetable in effect from a day on
    /// has these; the group's first is in effect from any day.
    fn ab_weeks_with(&self, weeks: AbWeeks, first_day: Option<NaiveDate>) -> AbWeeks {
        match first_day {
            Some(day) => weeks.after(self.timetables.ab_weeks.as_ref(), monday_of(day)),
            None => weeks,
        }
    }

    /// The timetable in effect and every later one, in order.
    fn still_to_apply(&self) -> impl Iterator<Item = &Timetable> {
        self.timetables
            .iter()
            .filter(|timetable| !self.is_over(timetable))
    }

    /// The school days of a timetable once the group's are others. It gets the
    /// days added and loses the ones removed, so one still to come keeps those
    /// only it has.
    fn school_days_after(&self, timetable: &Timetable, chosen: &SchoolDays) -> SchoolDays {
        let had_school = |day: i32| {
            self.still_to_apply()
                .any(|timetable| timetable.school_days.contains(day))
        };
        let days: Vec<i32> = chosen
            .as_slice()
            .iter()
            .copied()
            .filter(|day| timetable.school_days.contains(*day) || !had_school(*day))
            .collect();
        // Left without any, it has them as the others do.
        SchoolDays::try_from(days).unwrap_or_else(|_| chosen.clone())
    }

    /// The timetables right before and after one.
    fn neighbours(&self, id: Uuid) -> (Option<&Timetable>, Option<&Timetable>) {
        let in_order: Vec<&Timetable> = self.timetables.iter().collect();
        let Some(position) = in_order.iter().position(|timetable| timetable.id == id) else {
            return (None, None);
        };
        (
            position.checked_sub(1).map(|before| in_order[before]),
            in_order.get(position + 1).copied(),
        )
    }
}

/// Loads the group's timetables for a change and makes any other wait, so no
/// two ever see each other half done. Every change goes through here, so this
/// counts them.
async fn lock_schedule(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<LockedSchedule> {
    let group = sqlx::query!(
        r#"UPDATE groups SET schedule_revision = schedule_revision + 1 WHERE id = $1
           RETURNING ab_weeks, dalton_enabled, old.schedule_revision AS "revision!",
                     (now() AT TIME ZONE time_zone)::date AS "today!""#,
        tenant_id
    )
    .fetch_optional(&mut *db)
    .await?
    .ok_or_else(AppError::group_not_found)?;
    let timetables = load_timetables(db, tenant_id).await?;

    Ok(LockedSchedule {
        today: group.today,
        timetables: Timetables::new(
            timetables,
            group.ab_weeks.and_then(AbWeeks::from_stored),
            Vec::new(),
        ),
        dalton_enabled: group.dalton_enabled,
        revision: group.revision,
    })
}

/// A lesson of a timetable as it is stored.
#[derive(Debug, Clone, PartialEq)]
struct StoredLesson {
    id: Uuid,
    identity: Identity,
    slot: i32,
    duration: i32,
    room: Option<String>,
    ab_week: Option<AbWeek>,
}

/// What there is to know about a lesson besides what its timetable says.
#[derive(Debug, Clone, Copy)]
struct Standing {
    /// Another timetable has it as well.
    is_shared: bool,
    /// Its subject or course is deleted, which only earlier timetables keep.
    is_former: bool,
}

/// Every lesson of a timetable, those on days without school included. One of
/// a deleted course is still named by the id the course had.
async fn stored_lessons(
    db: &mut PgConnection,
    timetable_id: Uuid,
) -> AppResult<Vec<(StoredLesson, Standing)>> {
    Ok(sqlx::query!(
        r#"SELECT l.id, l.day, l.subject_id, l.is_dalton,
                  COALESCE(l.course_id, l.former_course_id) AS course_id,
                  (l.former_subject_name IS NOT NULL
                   OR l.former_course_id IS NOT NULL) AS "is_former!",
                  tl.slot, tl.duration, tl.room, tl.ab_week AS "ab_week: AbWeek",
                  EXISTS (SELECT 1 FROM timetable_lessons other
                          WHERE other.lesson_id = l.id
                            AND other.timetable_id <> tl.timetable_id) AS "is_shared!"
           FROM timetable_lessons tl
           JOIN lessons l ON l.id = tl.lesson_id
           WHERE tl.timetable_id = $1"#,
        timetable_id
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(|row| {
        let lesson = StoredLesson {
            id: row.id,
            identity: Identity {
                day: row.day,
                subject_id: row.subject_id,
                course_id: row.course_id,
                is_dalton: row.is_dalton,
            },
            slot: row.slot,
            duration: row.duration,
            room: row.room,
            ab_week: row.ab_week,
        };
        let standing = Standing {
            is_shared: row.is_shared,
            is_former: row.is_former,
        };
        (lesson, standing)
    })
    .collect())
}

/// Lessons split into one array per column, so a whole timetable is written
/// with a single `UNNEST` statement instead of one round-trip per lesson.
#[derive(Default)]
struct LessonColumns {
    ids: Vec<Uuid>,
    days: Vec<i32>,
    subject_ids: Vec<Option<Uuid>>,
    course_ids: Vec<Option<Uuid>>,
    is_dalton: Vec<bool>,
    slots: Vec<i32>,
    durations: Vec<i32>,
    rooms: Vec<Option<String>>,
    ab_weeks: Vec<Option<&'static str>>,
}

impl<'a> FromIterator<&'a StoredLesson> for LessonColumns {
    fn from_iter<T: IntoIterator<Item = &'a StoredLesson>>(lessons: T) -> Self {
        let mut columns = Self::default();
        for lesson in lessons {
            columns.ids.push(lesson.id);
            columns.days.push(lesson.identity.day);
            columns.subject_ids.push(lesson.identity.subject_id);
            columns.course_ids.push(lesson.identity.course_id);
            columns.is_dalton.push(lesson.identity.is_dalton);
            columns.slots.push(lesson.slot);
            columns.durations.push(lesson.duration);
            columns.rooms.push(lesson.room.clone());
            columns.ab_weeks.push(lesson.ab_week.map(AbWeek::as_str));
        }
        columns
    }
}

/// Lessons on days without school were never part of what was edited, so a new
/// timetable has them too, for when their day is back.
async fn copy_lessons_without_school(
    db: &mut PgConnection,
    from: Uuid,
    to: Uuid,
    school_days: &SchoolDays,
) -> AppResult<()> {
    sqlx::query!(
        r#"INSERT INTO timetable_lessons
               (timetable_id, lesson_id, tenant_id, slot, duration, room, ab_week)
           SELECT $1, tl.lesson_id, tl.tenant_id, tl.slot, tl.duration, tl.room, tl.ab_week
           FROM timetable_lessons tl JOIN lessons l ON l.id = tl.lesson_id
           WHERE tl.timetable_id = $2 AND l.day <> ALL($3)
           ON CONFLICT DO NOTHING"#,
        to,
        from,
        school_days.as_slice()
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Takes the lessons that were left out of a timetable, again except for those
/// on days without school.
async fn remove_other_lessons(
    db: &mut PgConnection,
    timetable_id: Uuid,
    school_days: &SchoolDays,
    kept: &[StoredLesson],
) -> AppResult<()> {
    let kept: Vec<Uuid> = kept.iter().map(|lesson| lesson.id).collect();
    sqlx::query!(
        r#"DELETE FROM timetable_lessons tl USING lessons l
           WHERE tl.timetable_id = $1 AND l.id = tl.lesson_id
             AND l.day = ANY($2) AND l.id <> ALL($3)"#,
        timetable_id,
        school_days.as_slice(),
        &kept
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Lessons no timetable has any more go, along with their changes; notes keep
/// their date.
async fn delete_unused_lessons(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM lessons l
           WHERE l.tenant_id = $1
             AND NOT EXISTS (SELECT 1 FROM timetable_lessons WHERE lesson_id = l.id)"#,
        tenant_id
    )
    .execute(db)
    .await?;
    Ok(())
}

/// The day's layout is part of what the group's settings show.
async fn publish_schedule(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<()> {
    publish(
        db,
        [
            Notice::group(tenant_id, GroupTopic::Schedule),
            Notice::group(tenant_id, GroupTopic::Settings),
        ],
    )
    .await?;
    Ok(())
}

/// The courses each subject or course with a changed lesson stands for, whose
/// members are told.
async fn courses_of_lessons(
    db: &mut PgConnection,
    tenant_id: Uuid,
    lessons: impl IntoIterator<Item = Identity>,
) -> AppResult<Vec<Option<Vec<Uuid>>>> {
    let (subject_ids, course_ids): (Vec<_>, Vec<_>) = lessons
        .into_iter()
        .map(|lesson| (lesson.subject_id, lesson.course_id))
        .collect::<HashSet<_>>()
        .into_iter()
        .unzip();
    Ok(sqlx::query_scalar!(
        r#"SELECT lesson_push_courses($1, t.subject_id, t.course_id) AS "courses?"
           FROM UNNEST($2::uuid[], $3::uuid[]) AS t(subject_id, course_id)"#,
        tenant_id,
        &subject_ids as &[Option<Uuid>],
        &course_ids as &[Option<Uuid>],
    )
    .fetch_all(db)
    .await?)
}

/// The lessons as a timetable with these school days and weeks shows them.
fn shown_lessons<'a>(
    lessons: impl IntoIterator<Item = &'a StoredLesson>,
    school_days: &SchoolDays,
    has_ab_weeks: bool,
) -> Vec<StoredLesson> {
    lessons
        .into_iter()
        .filter(|lesson| school_days.contains(lesson.identity.day))
        .map(|lesson| StoredLesson {
            ab_week: lesson.ab_week.filter(|_| has_ab_weeks),
            ..lesson.clone()
        })
        .collect()
}

/// The lessons only one of two versions of a timetable has, or has like that.
fn changed_lessons(before: &[StoredLesson], after: &[StoredLesson]) -> Vec<Identity> {
    let only_in = |these: &[StoredLesson], others: &[StoredLesson]| -> Vec<Identity> {
        let others: HashMap<Uuid, &StoredLesson> =
            others.iter().map(|lesson| (lesson.id, lesson)).collect();
        these
            .iter()
            .filter(|lesson| others.get(&lesson.id) != Some(lesson))
            .map(|lesson| lesson.identity)
            .collect()
    };
    let mut changed = only_in(before, after);
    changed.extend(only_in(after, before));
    changed
}

/// Blank text changes nothing, so it is stored as no change at all.
fn non_blank(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

/// Whether a room or subject typed into the schedule is more than it can show:
/// too long once trimmed, or holding control characters (Postgres rejects NUL).
fn unfit_schedule_text(text: Option<&str>) -> bool {
    text.map(str::trim)
        .is_some_and(|t| t.chars().count() > MAX_ROOM_CHARS || t.chars().any(char::is_control))
}

/// Bounds the free-form parts of a substitution to what the schedule can show,
/// and rejects one that would leave the lesson as it is.
fn validate_schedule_sub(dto: ScheduleSubDto) -> AppResult<ScheduleSubDto> {
    let dto = ScheduleSubDto {
        subject: non_blank(dto.subject),
        room: non_blank(dto.room),
        ..dto
    };

    if dto.day.is_some_and(|day| !is_weekday(day))
        || dto.slot.is_some_and(|slot| slot < 1)
        || dto.duration.is_some_and(|duration| duration < 1)
        || unfit_schedule_text(dto.subject.as_deref())
        || unfit_schedule_text(dto.room.as_deref())
    {
        return Err(AppError::bad_request(
            "The substitution does not fit the school week or its texts are too long.",
        ));
    }

    let changes_nothing = dto.cancelled != Some(true)
        && dto.day.is_none()
        && dto.slot.is_none()
        && dto.duration.is_none()
        && dto.subject.is_none()
        && dto.room.is_none();
    if changes_nothing {
        return Err(AppError::bad_request(
            "The substitution does not change the lesson.",
        ));
    }

    Ok(dto)
}

fn validate_schedule_config(config: &ScheduleConfigDto) -> AppResult<()> {
    if !(1..=MAX_PERIODS).contains(&config.total_slots) {
        return Err(AppError::bad_request(
            "The schedule must contain between 1 and 15 slots.",
        ));
    }
    validate_times(&config.start_time, config.lesson_duration_mins)?;
    if let Some(ShortDayTimesDto {
        start_time,
        lesson_duration_mins,
        ..
    }) = &config.short_day
    {
        validate_times(start_time, *lesson_duration_mins)?;
    }

    validate_breaks(config)
}

fn validate_times(start_time: &str, lesson_duration_mins: i32) -> AppResult<()> {
    if NaiveTime::parse_from_str(start_time, "%H:%M").is_err() {
        return Err(AppError::bad_request(
            "Start time must use the HH:MM format.",
        ));
    }
    if !LESSON_MINS.contains(&lesson_duration_mins) {
        return Err(AppError::bad_request(
            "Lesson duration must be between 10 and 120 minutes.",
        ));
    }
    Ok(())
}

fn stored_schedule_config(config: &ScheduleConfigDto) -> AppResult<serde_json::Value> {
    serde_json::to_value(config)
        .map_err(|_| AppError::internal("Failed to serialize the schedule configuration."))
}

/// Every break, on every day, follows one of the configured slots and lasts
/// between 1 and 180 minutes; only weekdays can have breaks of their own.
fn validate_breaks(config: &ScheduleConfigDto) -> AppResult<()> {
    let invalid = |breaks: &BTreeMap<i32, i32>| {
        breaks.iter().any(|(slot, duration)| {
            !(1..=config.total_slots).contains(slot) || !(1..=MAX_BREAK_MINS).contains(duration)
        })
    };

    if invalid(&config.breaks)
        || config
            .short_day
            .as_ref()
            .is_some_and(|short| invalid(&short.breaks))
        || config
            .day_breaks
            .iter()
            .any(|(day, breaks)| !is_weekday(*day) || invalid(breaks))
    {
        return Err(AppError::bad_request(
            "Breaks must belong to a valid slot and last between 1 and 180 minutes.",
        ));
    }

    Ok(())
}

/// Dalton stands in for a subject in the schedule, so a Dalton lesson cannot
/// point at a real subject or course as well.
fn validate_dalton_lesson(
    is_dalton: bool,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
) -> AppResult<()> {
    if is_dalton && (subject_id.is_some() || course_id.is_some()) {
        return Err(AppError::bad_request(
            "A Dalton lesson cannot belong to a subject or course.",
        ));
    }

    Ok(())
}

/// Whether this week or the next has other lessons now. A change further ahead,
/// such as after the next holidays, is no news yet.
fn ab_weeks_change_soon(
    previous: Option<&AbWeeks>,
    current: Option<&AbWeeks>,
    today: NaiveDate,
) -> bool {
    let this_monday = monday_of(today);
    [this_monday, this_monday + Days::new(7)]
        .into_iter()
        .any(|monday| {
            let week_in = |weeks: Option<&AbWeeks>| weeks.map(|weeks| weeks.week_of(monday));
            week_in(previous) != week_in(current)
        })
}

/// Every lesson lies within the timetable's periods and says no more than the
/// schedule can show.
fn validate_lessons(dto: &ReplaceScheduleDto) -> AppResult<()> {
    if dto.lessons.len() > MAX_LESSONS {
        return Err(AppError::bad_request(
            "A schedule may not contain more than 250 lessons.",
        ));
    }

    let mut ids = HashSet::new();
    for lesson in &dto.lessons {
        let last_slot = lesson.slot.checked_add(lesson.duration - 1);
        if lesson.slot < 1
            || lesson.duration < 1
            || last_slot.is_none_or(|last| last > dto.schedule_config.total_slots)
        {
            return Err(AppError::bad_request(LESSON_OUTSIDE_WEEK));
        }
        if unfit_schedule_text(lesson.room.as_deref()) {
            return Err(AppError::bad_request(
                "Room names may not exceed 100 characters or contain control characters.",
            ));
        }
        if lesson.id.is_some_and(|id| !ids.insert(id)) {
            return Err(AppError::bad_request(
                "Duplicate lesson IDs are not allowed.",
            ));
        }
        validate_dalton_lesson(lesson.is_dalton, lesson.subject_id, lesson.course_id)?;
    }
    Ok(())
}

/// The lesson a saved one was, if what it is of stayed the same: a lesson of a
/// deleted course, or of Dalton once that is turned off, may stay one.
fn known_with_same_subject<'a>(
    lesson: &ScheduleLessonDto,
    known: &'a [(StoredLesson, Standing)],
) -> Option<&'a (StoredLesson, Standing)> {
    known.iter().find(|(known, _)| {
        Some(known.id) == lesson.id
            && known.identity
                == Identity {
                    day: known.identity.day,
                    ..Identity::from(lesson)
                }
    })
}

/// The lessons as they are stored. Without A and B weeks nobody sees what a
/// lesson has of them, so saving it changes nothing about that.
fn lessons_to_store(
    saved: &[ScheduleLessonDto],
    plan: &[PlannedLesson],
    known: &[(StoredLesson, Standing)],
    has_ab_weeks: bool,
) -> Vec<StoredLesson> {
    saved
        .iter()
        .zip(plan)
        .map(|(lesson, planned)| {
            let ab_week = lesson.ab_week.filter(|_| has_ab_weeks).unwrap_or_else(|| {
                known
                    .iter()
                    .find(|(known, _)| known.id == planned.id || Some(known.id) == lesson.id)
                    .and_then(|(known, _)| known.ab_week)
            });
            StoredLesson {
                id: planned.id,
                identity: planned.identity,
                slot: lesson.slot,
                duration: lesson.duration,
                room: non_blank(lesson.room.clone()),
                ab_week,
            }
        })
        .collect()
}

impl ScheduleEditor {
    pub fn from_state(s: &AppState) -> Self {
        Self { db: s.db.clone() }
    }

    /// Saves the lessons and times of a timetable: as a new one that starts
    /// on a day, or as a correction of the timetable itself. Gives the id of
    /// the one they are in.
    pub async fn save_timetable(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ReplaceScheduleDto,
    ) -> AppResult<Uuid> {
        validate_schedule_config(&dto.schedule_config)?;
        validate_lessons(&dto)?;

        let mut tx = self.db.begin().await?;
        let schedule = lock_schedule(&mut tx, tenant_id).await?;
        if dto
            .revision
            .is_some_and(|revision| revision != schedule.revision)
        {
            return Err(AppError::EditConflict(None));
        }
        let edited = match dto.timetable_id {
            Some(id) => schedule.find(id)?,
            None => schedule.current(),
        };
        let known = stored_lessons(&mut tx, edited.id).await?;
        let assigned: Vec<&ScheduleLessonDto> = dto
            .lessons
            .iter()
            .filter(|lesson| known_with_same_subject(lesson, &known).is_none())
            .collect();
        if !schedule.dalton_enabled && assigned.iter().any(|lesson| lesson.is_dalton) {
            return Err(AppError::bad_request(
                "Dalton is not enabled for this group.",
            ));
        }
        validate_lesson_references(&mut tx, tenant_id, &assigned).await?;

        let starts_on = schedule.first_day_of_new(edited, &dto, !known.is_empty())?;

        let mut config = dto.schedule_config;
        if dto.timetable_id.is_none() {
            // Nor do they know short days, which must not go because of that.
            config.short_day.clone_from(&edited.config.short_day);
        }
        let school_days = dto
            .school_days
            .unwrap_or_else(|| edited.school_days.clone());
        if !dto
            .lessons
            .iter()
            .all(|lesson| school_days.contains(lesson.day))
        {
            return Err(AppError::bad_request(LESSON_OUTSIDE_WEEK));
        }
        let has_ab_weeks = dto
            .ab_weeks
            .as_ref()
            .map_or(edited.has_ab_weeks, Option::is_some);

        let plan = plan_lessons(
            &dto.lessons,
            &known
                .iter()
                .map(|(lesson, standing)| KnownLesson {
                    id: lesson.id,
                    identity: lesson.identity,
                    slot: lesson.slot,
                    is_shared: standing.is_shared,
                })
                .collect::<Vec<_>>(),
            if starts_on.is_some() {
                Saving::NewTimetable
            } else {
                Saving::Correction
            },
        );
        let lessons = lessons_to_store(&dto.lessons, &plan, &known, has_ab_weeks);
        let before = known.iter().map(|(lesson, _)| lesson);
        let changed = changed_lessons(
            &shown_lessons(before, &edited.school_days, edited.has_ab_weeks),
            &shown_lessons(&lessons, &school_days, has_ab_weeks),
        );
        let has_other_days = config != edited.config || school_days != edited.school_days;
        // A native app that does not ask from when on it holds needs no new
        // timetable for one saved as it was.
        if dto.timetable_id.is_none()
            && dto.ab_weeks.is_none()
            && changed.is_empty()
            && !has_other_days
        {
            return Ok(edited.id);
        }
        // On another day, a lesson of a deleted subject or course still is one.
        let former: Vec<Option<Uuid>> = dto
            .lessons
            .iter()
            .map(|lesson| {
                known_with_same_subject(lesson, &known)
                    .filter(|(_, standing)| standing.is_former)
                    .and(lesson.id)
            })
            .collect();

        let timetable_id = sqlx::query_scalar!(
            r#"INSERT INTO timetables AS t
                   (id, tenant_id, starts_on, schedule_config, school_days, has_ab_weeks)
               VALUES ($1, $2, $3, $4, $5, $6)
               ON CONFLICT (id) DO UPDATE SET
                   schedule_config = EXCLUDED.schedule_config,
                   school_days = EXCLUDED.school_days,
                   has_ab_weeks = EXCLUDED.has_ab_weeks,
                   created_at = CASE WHEN $7 THEN now() ELSE t.created_at END
               RETURNING id"#,
            starts_on.map_or(edited.id, |_| Uuid::new_v4()),
            tenant_id,
            starts_on.or(edited.starts_on),
            stored_schedule_config(&config)?,
            school_days.as_slice(),
            has_ab_weeks,
            known.is_empty()
        )
        .fetch_one(&mut *tx)
        .await?;

        store_lessons(&mut tx, tenant_id, timetable_id, &plan, &lessons, &former).await?;
        if starts_on.is_some() {
            copy_lessons_without_school(&mut tx, edited.id, timetable_id, &school_days).await?;
        } else {
            remove_other_lessons(&mut tx, timetable_id, &school_days, &lessons).await?;
            let last_day = schedule.timetables.last_day_of(edited.id);
            for planned in &plan {
                if let Fate::SplitFrom(old) = planned.fate {
                    move_references(&mut tx, old, planned.id, edited.starts_on, last_day).await?;
                }
            }
        }
        delete_unused_lessons(&mut tx, tenant_id).await?;

        let previous_weeks = schedule
            .timetables
            .ab_weeks
            .as_ref()
            .filter(|_| edited.has_ab_weeks);
        let ab_weeks = match dto.ab_weeks {
            Some(Some(weeks)) => {
                let weeks = schedule.ab_weeks_with(weeks, starts_on.or(edited.starts_on));
                store_ab_weeks(&mut tx, tenant_id, &weeks).await?;
                Some(weeks)
            }
            Some(None) => None,
            None => previous_weeks.cloned(),
        };

        if !schedule.is_over(edited) {
            let weeks_change =
                ab_weeks_change_soon(previous_weeks, ab_weeks.as_ref(), schedule.today);
            let of_one_week = lessons
                .iter()
                .filter(|lesson| weeks_change && lesson.ab_week.is_some())
                .map(|lesson| lesson.identity);
            let concerned = changed.into_iter().chain(of_one_week);
            let mut affected = courses_of_lessons(&mut tx, tenant_id, concerned).await?;
            // Other times or days are everyone's.
            if has_other_days {
                affected.push(None);
            }
            let is_ahead = starts_on
                .or(edited.starts_on)
                .filter(|day| *day > schedule.today);
            push::schedule(&mut tx, tenant_id, user_id, affected, is_ahead).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:schedule:replace",
            json!({ "tenantId": tenant_id, "startsOn": starts_on }),
        )
        .await?;
        publish_schedule(&mut tx, tenant_id).await?;
        tx.commit().await?;

        Ok(timetable_id)
    }

    /// Lets a timetable start on another day. The group's first has none.
    pub async fn move_timetable(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        starts_on: NaiveDate,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let schedule = lock_schedule(&mut tx, tenant_id).await?;
        let timetable = schedule.find(id)?;
        let Some(previous_start) = timetable.starts_on else {
            return Err(AppError::bad_request("The first timetable has no start."));
        };
        let (previous, next) = schedule.neighbours(id);
        schedule.ensure_fits_between(starts_on, previous, next)?;

        sqlx::query!(
            r#"UPDATE timetables SET starts_on = $2 WHERE id = $1"#,
            id,
            starts_on
        )
        .execute(&mut *tx)
        .await?;
        remove_lessons_from_today(&mut tx, tenant_id, LeavingLessons::Former).await?;
        // Moved within the past, it is a day of the past that changes.
        if previous_start.max(starts_on) > schedule.today {
            let is_ahead = Some(starts_on).filter(|day| *day > schedule.today);
            push::schedule(&mut tx, tenant_id, user_id, [None], is_ahead).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:timetable:move",
            json!({ "tenantId": tenant_id, "startsOn": starts_on }),
        )
        .await?;
        publish_schedule(&mut tx, tenant_id).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Deletes a timetable, whose days the one before it takes over. The
    /// group's first has none before it.
    pub async fn delete_timetable(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let schedule = lock_schedule(&mut tx, tenant_id).await?;
        let timetable = schedule.find(id)?;
        if timetable.starts_on.is_none() {
            return Err(AppError::bad_request(
                "The first timetable can’t be deleted.",
            ));
        }

        sqlx::query!(r#"DELETE FROM timetables WHERE id = $1"#, id)
            .execute(&mut *tx)
            .await?;
        remove_lessons_from_today(&mut tx, tenant_id, LeavingLessons::Former).await?;
        if !schedule.is_over(timetable) {
            push::schedule(&mut tx, tenant_id, user_id, [None], None).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:timetable:delete",
            json!({ "tenantId": tenant_id, "startsOn": timetable.starts_on }),
        )
        .await?;
        publish_schedule(&mut tx, tenant_id).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Refused as soon as there are lessons, which another admin may just
    /// have saved: they have to fit the times. Without any, nobody has a
    /// schedule to be notified about.
    pub async fn save_schedule_times(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ScheduleTimesDto,
    ) -> AppResult<()> {
        validate_schedule_config(&dto.schedule_config)?;

        let mut tx = self.db.begin().await?;
        let schedule = lock_schedule(&mut tx, tenant_id).await?;
        let saved = sqlx::query!(
            r#"UPDATE timetables
               SET schedule_config = $2, school_days = $3,
                   has_ab_weeks = COALESCE($4, has_ab_weeks)
               WHERE id = $1
                 AND NOT EXISTS (SELECT 1 FROM timetable_lessons WHERE timetable_id = $1)"#,
            schedule.current().id,
            stored_schedule_config(&dto.schedule_config)?,
            dto.school_days.as_slice(),
            dto.ab_weeks.as_ref().map(Option::is_some)
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if saved == 0 {
            return Err(AppError::bad_request(
                "The group has lessons, which its times are saved with.",
            ));
        }
        if let Some(Some(weeks)) = dto.ab_weeks {
            let weeks = schedule.ab_weeks_with(weeks, schedule.current().starts_on);
            store_ab_weeks(&mut tx, tenant_id, &weeks).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:schedule:times",
            json!({ "tenantId": tenant_id }),
        )
        .await?;
        publish_schedule(&mut tx, tenant_id).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Turns A and B weeks on or off from today on, or changes which weeks
    /// are which.
    pub async fn save_ab_weeks(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        ab_weeks: Option<AbWeeks>,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let schedule = lock_schedule(&mut tx, tenant_id).await?;
        let current = schedule.current();
        let previous = schedule
            .timetables
            .ab_weeks
            .as_ref()
            .filter(|_| current.has_ab_weeks);

        let lessons = stored_lessons(&mut tx, current.id).await?;
        let of_one_week: Vec<Identity> = lessons
            .iter()
            .filter(|(lesson, _)| lesson.ab_week.is_some())
            .map(|(lesson, _)| lesson.identity)
            .collect();
        if ab_weeks.is_some() != current.has_ab_weeks && !of_one_week.is_empty() {
            start_today(&mut tx, tenant_id, &schedule).await?;
        }
        sqlx::query!(
            r#"UPDATE timetables SET has_ab_weeks = $2
               WHERE id IN (SELECT timetables_from_today($1))"#,
            tenant_id,
            ab_weeks.is_some()
        )
        .execute(&mut *tx)
        .await?;
        // Turned off, past weeks still need to know which one they were.
        let ab_weeks = ab_weeks.map(|weeks| schedule.ab_weeks_with(weeks, Some(schedule.today)));
        if let Some(weeks) = &ab_weeks {
            store_ab_weeks(&mut tx, tenant_id, weeks).await?;
        }

        if ab_weeks_change_soon(previous, ab_weeks.as_ref(), schedule.today) {
            let affected = courses_of_lessons(&mut tx, tenant_id, of_one_week).await?;
            push::schedule(&mut tx, tenant_id, user_id, affected, None).await?;
        }
        record_activity(
            &mut *tx,
            user_id,
            "group-admin:schedule:ab-weeks",
            json!({ "tenantId": tenant_id }),
        )
        .await?;
        publish_schedule(&mut tx, tenant_id).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Gives the lesson its change for one week, replacing the one it had
    /// that week, so a lesson never shows up more than once on the schedule.
    pub async fn save_schedule_sub(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ScheduleSubDto,
    ) -> AppResult<SubstitutionDto> {
        let dto = validate_schedule_sub(dto)?;
        let lesson_courses = self
            .validate_sub_target(
                tenant_id,
                dto.lesson_id,
                dto.week_start.monday(),
                dto.course_id,
            )
            .await?;

        let day_str = dto.day.map(|d| d.to_string());

        let mut tx = self.db.begin().await?;

        // The conflict guard keeps a change of another group untouched, even
        // though the lesson was already checked to belong to this one.
        let row = sqlx::query!(
            r#"INSERT INTO schedule_subs
                (tenant_id, lesson_id, week_start, course_id, day, slot, duration, subject, room, cancelled)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
               ON CONFLICT (lesson_id, week_start) DO UPDATE SET
                 course_id = EXCLUDED.course_id,
                 day = EXCLUDED.day,
                 slot = EXCLUDED.slot,
                 duration = EXCLUDED.duration,
                 subject = EXCLUDED.subject,
                 room = EXCLUDED.room,
                 cancelled = EXCLUDED.cancelled
               WHERE schedule_subs.tenant_id = EXCLUDED.tenant_id
               RETURNING id, cancelled, created_at, old.id IS NULL AS "created!",
                   old.course_id AS "previous?",
                   (old.course_id, old.day, old.slot, old.duration, old.subject, old.room, old.cancelled)
                   IS DISTINCT FROM
                   (new.course_id, new.day, new.slot, new.duration, new.subject, new.room, new.cancelled)
                   AS "changed!""#,
            tenant_id,
            dto.lesson_id,
            dto.week_start.monday(),
            dto.course_id,
            day_str.as_deref(),
            dto.slot,
            dto.duration,
            dto.subject,
            dto.room,
            dto.cancelled.unwrap_or(false)
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Lesson not found"))?;

        if row.changed {
            let previous = if row.created {
                dto.course_id
            } else {
                row.previous
            };
            let courses = match (previous, dto.course_id) {
                (Some(before), Some(after)) => Some(vec![before, after]),
                _ => lesson_courses,
            };
            let lesson = push::LessonWeek {
                lesson: dto.lesson_id,
                week_start: dto.week_start.monday(),
            };
            push::lesson_change(&mut tx, tenant_id, user_id, courses, lesson).await?;
        }

        record_activity(&mut *tx, user_id, if row.created {
                "schedule:sub:create"
            } else {
                "schedule:sub:update"
            }, json!({ "lessonId": dto.lesson_id, "weekStart": dto.week_start, "courseId": dto.course_id })).await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(SubstitutionDto {
            id: row.id,
            lesson_id: dto.lesson_id,
            course_id: dto.course_id,
            week_start: dto.week_start.monday(),
            day: dto.day,
            slot: dto.slot,
            duration: dto.duration,
            subject: dto.subject,
            room: dto.room,
            cancelled: row.cancelled,
            created_at: row.created_at,
        })
    }

    /// A substitution may only target a lesson this group has in that week,
    /// and a course only when that lesson is taught to it: either the lesson
    /// belongs to the course itself or the course is one of the lesson's
    /// subject.
    async fn validate_sub_target(
        &self,
        tenant_id: Uuid,
        lesson_id: Uuid,
        week_start: NaiveDate,
        course_id: Option<Uuid>,
    ) -> AppResult<Option<Vec<Uuid>>> {
        let target = sqlx::query!(
            r#"SELECT l.subject_id, COALESCE(l.course_id, l.former_course_id) AS lesson_course_id,
                      lesson_push_courses(l.tenant_id, l.subject_id, l.course_id) AS "courses?",
                      c.subject_id AS "course_subject_id?"
               FROM lessons l
               JOIN timetable_lessons tl
                   ON tl.lesson_id = l.id
                   AND tl.timetable_id = timetable_on(l.tenant_id, $4::date + l.day - 1)
               LEFT JOIN courses c ON c.id = $3 AND c.tenant_id = l.tenant_id
               WHERE l.id = $1 AND l.tenant_id = $2"#,
            lesson_id,
            tenant_id,
            course_id,
            week_start
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Lesson not found"))?;

        let Some(course_id) = course_id else {
            return Ok(target.courses);
        };

        let course_fits = match target.lesson_course_id {
            Some(lesson_course_id) => lesson_course_id == course_id,
            None => target
                .course_subject_id
                .is_some_and(|course_subject| target.subject_id == Some(course_subject)),
        };

        if course_fits {
            Ok(target.courses)
        } else {
            Err(AppError::bad_request(
                "The course does not take part in this lesson.",
            ))
        }
    }

    pub async fn delete_schedule_sub(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let removed = sqlx::query!(
            r#"DELETE FROM schedule_subs sub USING lessons lesson
               WHERE sub.id = $1 AND sub.tenant_id = $2
                 AND lesson.id = sub.lesson_id AND lesson.tenant_id = sub.tenant_id
               RETURNING sub.lesson_id, sub.week_start,
                         lesson_push_courses(lesson.tenant_id, lesson.subject_id,
                            COALESCE(sub.course_id, lesson.course_id)) AS "courses?""#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Substitution not found"))?;

        let lesson = push::LessonWeek {
            lesson: removed.lesson_id,
            week_start: removed.week_start,
        };
        push::lesson_change(&mut tx, tenant_id, user_id, removed.courses, lesson).await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(())
    }
}

/// Ensures every lesson only points at subjects and courses of this group, and
/// that a lesson's course really belongs to its subject.
async fn validate_lesson_references(
    db: &mut PgConnection,
    tenant_id: Uuid,
    lessons: &[&ScheduleLessonDto],
) -> AppResult<()> {
    let subject_ids: Vec<Uuid> = lessons
        .iter()
        .filter_map(|lesson| lesson.subject_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();

    if !subject_ids.is_empty() {
        let known = sqlx::query_scalar!(
            r#"SELECT COUNT(*) FROM subjects WHERE tenant_id = $1 AND id = ANY($2)"#,
            tenant_id,
            &subject_ids
        )
        .fetch_one(&mut *db)
        .await?
        .unwrap_or(0);

        if known != subject_ids.len() as i64 {
            return Err(AppError::bad_request(
                "A lesson references a subject outside this group.",
            ));
        }
    }

    let course_ids: Vec<Uuid> = lessons
        .iter()
        .filter_map(|lesson| lesson.course_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();

    if course_ids.is_empty() {
        return Ok(());
    }

    let course_subjects: HashMap<Uuid, Uuid> = sqlx::query!(
        r#"SELECT id, subject_id FROM courses WHERE tenant_id = $1 AND id = ANY($2)"#,
        tenant_id,
        &course_ids
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(|row| (row.id, row.subject_id))
    .collect();

    for lesson in lessons {
        let Some(course_id) = lesson.course_id else {
            continue;
        };

        let Some(course_subject) = course_subjects.get(&course_id) else {
            return Err(AppError::bad_request(
                "A lesson references a course outside this group.",
            ));
        };

        if lesson
            .subject_id
            .is_some_and(|subject_id| subject_id != *course_subject)
        {
            return Err(AppError::bad_request(
                "A lesson references a course that belongs to a different subject.",
            ));
        }
    }

    Ok(())
}

/// Writes the lessons of a timetable. `former` names, for each of them, the
/// lesson of a deleted subject or course it was and still is, whose names it
/// keeps.
async fn store_lessons(
    db: &mut PgConnection,
    tenant_id: Uuid,
    timetable_id: Uuid,
    plan: &[PlannedLesson],
    lessons: &[StoredLesson],
    former: &[Option<Uuid>],
) -> AppResult<()> {
    let (written, former): (Vec<&StoredLesson>, Vec<Option<Uuid>>) = lessons
        .iter()
        .zip(plan)
        .zip(former)
        .filter(|((_, planned), _)| planned.fate != Fate::Kept)
        .map(|((lesson, _), former)| (lesson, *former))
        .unzip();
    let columns = LessonColumns::from_iter(written);
    sqlx::query!(
        r#"INSERT INTO lessons
               (id, tenant_id, day, subject_id, course_id, is_dalton,
                former_subject_name, former_course_name, former_course_id)
           SELECT t.id, $1, t.day, t.subject_id,
                  CASE WHEN former.former_course_id IS NULL THEN t.course_id END,
                  t.is_dalton,
                  former.former_subject_name, former.former_course_name, former.former_course_id
           FROM UNNEST($2::uuid[], $3::int4[], $4::uuid[], $5::uuid[], $6::bool[], $7::uuid[])
                AS t(id, day, subject_id, course_id, is_dalton, former_id)
           LEFT JOIN lessons former ON former.id = t.former_id AND former.tenant_id = $1
           ON CONFLICT (id) DO UPDATE SET
               day = EXCLUDED.day,
               subject_id = EXCLUDED.subject_id,
               course_id = EXCLUDED.course_id,
               is_dalton = EXCLUDED.is_dalton,
               former_subject_name = EXCLUDED.former_subject_name,
               former_course_name = EXCLUDED.former_course_name,
               former_course_id = EXCLUDED.former_course_id
           WHERE lessons.tenant_id = EXCLUDED.tenant_id"#,
        tenant_id,
        &columns.ids,
        &columns.days,
        &columns.subject_ids as &[Option<Uuid>],
        &columns.course_ids as &[Option<Uuid>],
        &columns.is_dalton,
        &former as &[Option<Uuid>]
    )
    .execute(&mut *db)
    .await?;

    let columns = LessonColumns::from_iter(lessons);
    sqlx::query!(
        r#"INSERT INTO timetable_lessons
               (timetable_id, lesson_id, tenant_id, slot, duration, room, ab_week)
           SELECT $1, t.id, $2, t.slot, t.duration, t.room, t.ab_week
           FROM UNNEST($3::uuid[], $4::int4[], $5::int4[], $6::text[], $7::text[])
                AS t(id, slot, duration, room, ab_week)
           ON CONFLICT (timetable_id, lesson_id) DO UPDATE SET
               slot = EXCLUDED.slot,
               duration = EXCLUDED.duration,
               room = EXCLUDED.room,
               ab_week = EXCLUDED.ab_week"#,
        timetable_id,
        tenant_id,
        &columns.ids,
        &columns.slots,
        &columns.durations,
        &columns.rooms as &[Option<String>],
        &columns.ab_weeks as &[Option<&str>]
    )
    .execute(db)
    .await?;
    Ok(())
}

async fn store_ab_weeks(db: &mut PgConnection, tenant_id: Uuid, weeks: &AbWeeks) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE groups SET ab_weeks = $2 WHERE id = $1"#,
        tenant_id,
        json!(weeks)
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Changes which weekdays have school from today on. Past weeks keep theirs
/// where that makes a difference to their lessons.
pub async fn change_school_days(
    db: &mut PgConnection,
    tenant_id: Uuid,
    days: &SchoolDays,
) -> AppResult<()> {
    let schedule = lock_schedule(db, tenant_id).await?;
    let current = schedule.current();
    let current_days = schedule.school_days_after(current, days);
    let changed: Vec<i32> = (1..=7)
        .filter(|day| current.school_days.contains(*day) != current_days.contains(*day))
        .collect();
    let lessons = stored_lessons(db, current.id).await?;
    let is_used = lessons
        .iter()
        .any(|(lesson, _)| changed.contains(&lesson.identity.day))
        || sqlx::query_scalar!(
            r#"SELECT EXISTS (SELECT 1 FROM schedule_subs
                              WHERE tenant_id = $1 AND day = ANY($2)) AS "exists!""#,
            tenant_id,
            &changed.iter().map(i32::to_string).collect::<Vec<_>>()
        )
        .fetch_one(&mut *db)
        .await?;

    let started = if is_used {
        start_today(db, tenant_id, &schedule).await?
    } else {
        None
    };
    for timetable in schedule.still_to_apply() {
        let id = started
            .filter(|_| timetable.id == current.id)
            .unwrap_or(timetable.id);
        let school_days = schedule.school_days_after(timetable, days);
        sqlx::query!(
            r#"UPDATE timetables SET school_days = $2 WHERE id = $1"#,
            id,
            school_days.as_slice()
        )
        .execute(&mut *db)
        .await?;
    }
    Ok(())
}

/// Has the timetable in effect start today, as a copy of what it was so far,
/// so that what changes about it now leaves the past alone. Gives the copy's
/// id; none where there is no past.
async fn start_today(
    db: &mut PgConnection,
    tenant_id: Uuid,
    schedule: &LockedSchedule,
) -> AppResult<Option<Uuid>> {
    let current = schedule.current();
    if !schedule.has_past(current) {
        return Ok(None);
    }
    let copy = Uuid::new_v4();
    sqlx::query!(
        r#"WITH copy AS (
               INSERT INTO timetables
                   (id, tenant_id, starts_on, schedule_config, school_days, has_ab_weeks)
               SELECT $4, tenant_id, $3, schedule_config, school_days, has_ab_weeks
               FROM timetables WHERE id = $1 AND tenant_id = $2
               RETURNING id
           )
           INSERT INTO timetable_lessons
               (timetable_id, lesson_id, tenant_id, slot, duration, room, ab_week)
           SELECT copy.id, tl.lesson_id, tl.tenant_id, tl.slot, tl.duration, tl.room, tl.ab_week
           FROM copy, timetable_lessons tl
           WHERE tl.timetable_id = $1"#,
        current.id,
        tenant_id,
        schedule.today,
        copy
    )
    .execute(db)
    .await?;
    Ok(Some(copy))
}

/// Which lessons leave the schedule from today on.
#[derive(Debug, Clone, Copy)]
pub(super) enum LeavingLessons {
    Dalton,
    OfCourse(Uuid),
    /// Those of what the group no longer has, which come back with an earlier
    /// timetable that is in effect again.
    Former,
}

/// Takes lessons out of the timetable in effect and every later one. Says
/// whether there were any.
pub(super) async fn remove_lessons_from_today(
    db: &mut PgConnection,
    tenant_id: Uuid,
    leaving: LeavingLessons,
) -> AppResult<bool> {
    let schedule = lock_schedule(db, tenant_id).await?;
    let (dalton, course_id, former) = match leaving {
        LeavingLessons::Dalton => (true, None, false),
        LeavingLessons::OfCourse(id) => (false, Some(id), false),
        LeavingLessons::Former => (!schedule.dalton_enabled, None, true),
    };
    let current = stored_lessons(db, schedule.current().id).await?;
    if current.iter().any(|(lesson, standing)| {
        (dalton && lesson.identity.is_dalton)
            || (course_id.is_some() && lesson.identity.course_id == course_id)
            || (former && standing.is_former)
    }) {
        start_today(db, tenant_id, &schedule).await?;
    }
    let removed = sqlx::query!(
        r#"DELETE FROM timetable_lessons tl USING lessons l
           WHERE l.id = tl.lesson_id
             AND tl.timetable_id IN (SELECT timetables_from_today($1))
             AND (($2 AND l.is_dalton)
                  OR l.course_id = $3
                  OR ($4 AND (l.former_subject_name IS NOT NULL
                              OR l.former_course_id IS NOT NULL)))"#,
        tenant_id,
        dalton,
        course_id,
        former
    )
    .execute(&mut *db)
    .await?
    .rows_affected();
    delete_unused_lessons(db, tenant_id).await?;
    Ok(removed > 0)
}

/// Takes the Dalton lessons out when a group turns Dalton off, and tells
/// everyone if there were any.
pub async fn remove_dalton_lessons(
    db: &mut PgConnection,
    tenant_id: Uuid,
    user_id: Uuid,
) -> AppResult<()> {
    if remove_lessons_from_today(db, tenant_id, LeavingLessons::Dalton).await? {
        push::schedule(db, tenant_id, user_id, [None], None).await?;
    }
    Ok(())
}

/// Every group has a timetable from the start, still without lessons.
pub async fn create_first_timetable(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<()> {
    sqlx::query!(
        r#"INSERT INTO timetables (tenant_id) VALUES ($1)"#,
        tenant_id
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Makes what names a lesson on the days of one timetable name another one.
async fn move_references(
    db: &mut PgConnection,
    from: Uuid,
    to: Uuid,
    first_day: Option<NaiveDate>,
    last_day: Option<NaiveDate>,
) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE schedule_subs sub SET lesson_id = $2
           FROM lessons l
           WHERE sub.lesson_id = $1 AND l.id = $1
             AND sub.week_start + l.day - 1 >= COALESCE($3, '-infinity'::date)
             AND sub.week_start + l.day - 1 <= COALESCE($4, 'infinity'::date)"#,
        from,
        to,
        first_day,
        last_day
    )
    .execute(&mut *db)
    .await?;
    lesson_link::relink_lesson(db, from, to, first_day, last_day).await?;
    suggestions::service::relink_lesson(db, from, to, first_day, last_day).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        common::school_week::WeekStart,
        schedule::timetable::tests::{date, timetable},
    };

    #[test]
    fn only_changed_a_and_b_weeks_of_this_and_the_next_week_are_news() {
        let weeks = |json: &str| AbWeeks::from_stored(serde_json::from_str(json).unwrap());
        let known = weeks(r#"[{"from":"2026-11-02","week":"A"}]"#);
        // A Wednesday in a B week.
        let today = "2026-11-11".parse().unwrap();
        let changes_soon = |current: Option<AbWeeks>| {
            ab_weeks_change_soon(known.as_ref(), current.as_ref(), today)
        };

        assert!(!changes_soon(known.clone()));
        assert!(changes_soon(weeks(r#"[{"from":"2026-11-09","week":"A"}]"#)));
        assert!(changes_soon(None));
        assert!(changes_soon(weeks(
            r#"[{"from":"2026-11-02","week":"A"},{"from":"2026-11-16","week":"B"}]"#
        )));
        assert!(!changes_soon(weeks(
            r#"[{"from":"2026-11-02","week":"A"},{"from":"2027-01-11","week":"A"}]"#
        )));
    }

    #[test]
    fn dalton_lessons_cannot_point_at_a_subject_or_course() {
        let id = Some(Uuid::nil());

        assert!(validate_dalton_lesson(true, None, None).is_ok());
        assert!(validate_dalton_lesson(true, id, None).is_err());
        assert!(validate_dalton_lesson(true, None, id).is_err());
        assert!(validate_dalton_lesson(false, id, id).is_ok());
    }

    fn sub(day: Option<i32>, room: Option<&str>) -> ScheduleSubDto {
        ScheduleSubDto {
            lesson_id: Uuid::nil(),
            week_start: WeekStart::try_from(date("2026-10-05")).unwrap(),
            course_id: None,
            day,
            slot: Some(1),
            duration: Some(1),
            subject: None,
            room: room.map(str::to_owned),
            cancelled: None,
        }
    }

    fn config(breaks: &[(i32, i32)], day_breaks: &[(i32, &[(i32, i32)])]) -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 6,
            lesson_duration_mins: 45,
            breaks: breaks.iter().copied().collect(),
            day_breaks: day_breaks
                .iter()
                .map(|(day, breaks)| (*day, breaks.iter().copied().collect()))
                .collect(),
            short_day: None,
        }
    }

    #[test]
    fn a_short_day_has_times_like_any_other() {
        let with_short_day = |start_time: &str, lesson_duration_mins, breaks: &[(i32, i32)]| {
            validate_schedule_config(&ScheduleConfigDto {
                short_day: Some(ShortDayTimesDto {
                    start_time: start_time.to_owned(),
                    lesson_duration_mins,
                    breaks: breaks.iter().copied().collect(),
                }),
                ..config(&[], &[])
            })
        };

        assert!(with_short_day("08:00", 30, &[(2, 10)]).is_ok());
        assert!(with_short_day("eight", 30, &[]).is_err());
        assert!(with_short_day("08:00", 5, &[]).is_err());
        assert!(with_short_day("08:00", 30, &[(7, 10)]).is_err());
    }

    #[test]
    fn breaks_follow_a_slot_and_last_a_bounded_time() {
        assert!(validate_breaks(&config(&[(2, 20), (4, 10)], &[])).is_ok());
        assert!(validate_breaks(&config(&[(0, 20)], &[])).is_err());
        assert!(validate_breaks(&config(&[(7, 20)], &[])).is_err());
        assert!(validate_breaks(&config(&[(2, 0)], &[])).is_err());
        assert!(validate_breaks(&config(&[(2, 181)], &[])).is_err());
    }

    #[test]
    fn only_weekdays_have_breaks_of_their_own() {
        assert!(validate_breaks(&config(&[(2, 20)], &[(3, &[(1, 20)]), (6, &[])])).is_ok());
        assert!(validate_breaks(&config(&[], &[(8, &[(2, 20)])])).is_err());
        assert!(validate_breaks(&config(&[], &[(0, &[(2, 20)])])).is_err());
        assert!(validate_breaks(&config(&[], &[(3, &[(7, 20)])])).is_err());
    }

    #[test]
    fn substitutions_stay_within_the_week() {
        assert!(validate_schedule_sub(sub(Some(7), None)).is_ok());
        assert!(validate_schedule_sub(sub(None, None)).is_ok());
        assert!(validate_schedule_sub(sub(Some(8), None)).is_err());
        assert!(validate_schedule_sub(sub(Some(0), None)).is_err());
    }

    #[test]
    fn substitution_texts_are_bounded() {
        let long = "x".repeat(MAX_ROOM_CHARS + 1);
        assert!(validate_schedule_sub(sub(None, Some(&long))).is_err());
    }

    #[test]
    fn substitution_texts_are_trimmed() {
        let saved = validate_schedule_sub(sub(None, Some("  R101 "))).unwrap();
        assert_eq!(saved.room.as_deref(), Some("R101"));
    }

    #[test]
    fn substitutions_have_to_change_the_lesson() {
        let unchanged = || ScheduleSubDto {
            slot: None,
            duration: None,
            ..sub(None, Some("   "))
        };
        assert!(validate_schedule_sub(unchanged()).is_err());
        assert!(
            validate_schedule_sub(ScheduleSubDto {
                cancelled: Some(false),
                ..unchanged()
            })
            .is_err()
        );
        assert!(
            validate_schedule_sub(ScheduleSubDto {
                cancelled: Some(true),
                ..unchanged()
            })
            .is_ok()
        );
    }

    fn schedule(today: &str, timetables: Vec<Timetable>) -> LockedSchedule {
        LockedSchedule {
            today: date(today),
            timetables: Timetables::new(timetables, None, Vec::new()),
            dalton_enabled: false,
            revision: 1,
        }
    }

    #[test]
    fn other_school_days_leave_a_later_timetable_those_only_it_has() {
        let with_days = |timetable, days: &[i32]| Timetable {
            school_days: SchoolDays::try_from(days.to_vec()).unwrap(),
            ..timetable
        };
        let schedule = schedule(
            "2026-12-01",
            vec![
                with_days(timetable(1, None), &[1, 2, 3, 7]),
                with_days(timetable(2, Some("2026-11-02")), &[1, 2, 3, 4, 5]),
                with_days(timetable(3, Some("2027-02-08")), &[1, 2, 3, 4, 6]),
            ],
        );
        let after = |chosen: &[i32]| {
            let chosen = SchoolDays::try_from(chosen.to_vec()).unwrap();
            schedule
                .still_to_apply()
                .map(|timetable| Vec::from(schedule.school_days_after(timetable, &chosen)))
                .collect::<Vec<_>>()
        };

        // Wednesday goes, and Sunday comes.
        assert_eq!(
            after(&[1, 2, 4, 5, 6, 7]),
            [vec![1, 2, 4, 5, 7], vec![1, 2, 4, 6, 7]]
        );
        assert_eq!(after(&[6]), [vec![6], vec![6]]);
    }

    #[test]
    fn every_timetable_keeps_its_turn() {
        let schedule = schedule(
            "2026-12-01",
            vec![
                timetable(1, None),
                timetable(2, Some("2026-11-02")),
                timetable(3, Some("2027-02-08")),
            ],
        );
        let current = schedule.current();
        let (previous, next) = schedule.neighbours(current.id);
        let fits = |day| {
            schedule
                .ensure_fits_between(date(day), Some(current), next)
                .is_ok()
        };

        assert_eq!(current.id, Uuid::from_u128(2));
        assert_eq!(previous.map(|first| first.id), Some(Uuid::from_u128(1)));
        assert!(!fits("2026-11-02"));
        assert!(fits("2026-11-03"));
        assert!(fits("2027-02-07"));
        assert!(!fits("2027-02-08"));
    }

    #[test]
    fn timetables_start_within_reach_of_today() {
        let schedule = schedule("2026-12-01", vec![timetable(1, None)]);
        let fits = |day| {
            schedule
                .ensure_fits_between(date(day), Some(schedule.current()), None)
                .is_ok()
        };

        assert!(fits("2024-12-01"));
        assert!(!fits("2024-10-01"));
        assert!(fits("2027-12-01"));
        assert!(!fits("2028-01-01"));
    }

    #[test]
    fn a_timetable_entered_or_started_today_has_no_past() {
        // Entered on 31 August.
        let first = || timetable(1, None);
        let second = || timetable(2, Some("2026-11-02"));
        let has_past = |today, timetables| {
            let schedule = schedule(today, timetables);
            schedule.has_past(schedule.current())
        };

        assert!(!has_past("2026-08-31", vec![first()]));
        assert!(has_past("2026-09-01", vec![first()]));
        assert!(!has_past("2026-11-02", vec![first(), second()]));
        assert!(has_past("2026-11-03", vec![first(), second()]));
    }

    fn stored(id: u128, slot: i32, room: &str) -> StoredLesson {
        StoredLesson {
            id: Uuid::from_u128(id),
            identity: Identity {
                day: 1,
                subject_id: Some(Uuid::from_u128(id * 100)),
                course_id: None,
                is_dalton: false,
            },
            slot,
            duration: 1,
            room: Some(room.to_owned()),
            ab_week: None,
        }
    }

    #[test]
    fn changed_lessons_are_those_added_removed_or_different() {
        let before = [stored(1, 1, "A1"), stored(2, 2, "A1"), stored(3, 3, "A1")];
        let after = [stored(1, 1, "A1"), stored(2, 2, "B2"), stored(4, 3, "A1")];
        let subjects: HashSet<u128> = changed_lessons(&before, &after)
            .into_iter()
            .filter_map(|lesson| lesson.subject_id.map(|id| id.as_u128()))
            .collect();

        assert_eq!(subjects, HashSet::from([200, 300, 400]));
        assert!(changed_lessons(&before, &before).is_empty());
    }
}
