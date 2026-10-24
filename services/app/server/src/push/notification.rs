//! What a group's members are notified of. A change that warrants a
//! notification records it in its own transaction, together with the devices
//! it goes to, so a rolled-back change is never sent and the sender
//! (`delivery`) only has to deliver.

use super::{devices::DEVICE_TTL_DAYS, dto::PushTarget};
use chrono::{Days, NaiveDate};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, types::Json};
use uuid::Uuid;

/// How long an announcement is worth telling a device that is offline.
const ANNOUNCEMENT_TTL_DAYS: i32 = 3;

/// What happened, as stored until every device got it. Each recipient reads it
/// in their own language, so it holds the facts rather than the text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Notification {
    #[serde(rename_all = "camelCase")]
    Announcement {
        announcement_id: Uuid,
        content: String,
    },
    ScheduleChange(ScheduleChange),
}

/// A lesson of one week changed, or its change was taken back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleChange {
    pub lesson_id: Uuid,
    pub week_start: NaiveDate,
    /// The lesson as the timetable has it.
    pub lesson: Lesson,
    pub change: LessonChange,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Lesson {
    /// 1 for Monday to 5 for Friday.
    pub day: i32,
    pub slot: i32,
    pub duration: i32,
    /// A `courses.subjects.*` key, the name the group owner typed, or `None`
    /// for a lesson whose subject was deleted.
    pub subject: Option<String>,
    /// The course the change applies to, when it applies to one.
    pub course: Option<String>,
    pub room: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum LessonChange {
    /// What the lesson's change sets; anything unset stays as planned.
    Set(Substitution),
    /// The change was deleted, so the lesson takes place as planned.
    Withdrawn,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Substitution {
    pub day: Option<i32>,
    pub slot: Option<i32>,
    pub duration: Option<i32>,
    pub subject: Option<String>,
    pub room: Option<String>,
    pub cancelled: bool,
}

impl ScheduleChange {
    /// The day the lesson is planned for.
    pub fn planned_date(&self) -> NaiveDate {
        date_in_week(self.week_start, self.lesson.day)
    }

    /// The day the lesson takes place now, which a change may have moved.
    pub fn date(&self) -> NaiveDate {
        match &self.change {
            LessonChange::Set(Substitution { day: Some(day), .. }) => {
                date_in_week(self.week_start, *day)
            }
            _ => self.planned_date(),
        }
    }
}

fn date_in_week(week_start: NaiveDate, day: i32) -> NaiveDate {
    let offset = u64::try_from(day.clamp(1, 7) - 1).unwrap_or_default();
    week_start + Days::new(offset)
}

impl Notification {
    pub fn target(&self, group_id: Uuid) -> PushTarget {
        match self {
            Self::Announcement { .. } => PushTarget::Announcement { group_id },
            Self::ScheduleChange(change) => PushTarget::ScheduleChange {
                group_id,
                date: change.date(),
            },
        }
    }

    /// A later notification with the same tag replaces this one on the
    /// device: each change to a lesson's week replaces the last.
    pub fn tag(&self) -> String {
        match self {
            Self::Announcement {
                announcement_id, ..
            } => format!("announcement-{announcement_id}"),
            Self::ScheduleChange(change) => {
                let lesson_week = Sha256::new()
                    .chain_update(change.lesson_id.as_bytes())
                    .chain_update(change.week_start.to_string())
                    .finalize();
                format!("schedule-{}", hex::encode(&lesson_week[..16]))
            }
        }
    }

    /// The tag where the push service sees it too, which only says that two
    /// notifications are about the same thing.
    pub fn collapse_id(&self) -> Option<String> {
        matches!(self, Self::ScheduleChange(_)).then(|| self.tag())
    }
}

/// Notifies the group's members of a new announcement, except its author and
/// whoever turned announcements off. Says whether anyone is to be told.
pub async fn announce(
    conn: &mut PgConnection,
    group_id: Uuid,
    author: Uuid,
    announcement_id: Uuid,
    content: &str,
) -> sqlx::Result<bool> {
    let notification = Notification::Announcement {
        announcement_id,
        content: content.to_owned(),
    };

    let recorded = sqlx::query!(
        r#"WITH recipients AS (
               SELECT d.id
               FROM push_devices d
               JOIN user_roles ur ON ur.user_id = d.user_id AND ur.tenant_id = $1
               JOIN users u ON u.id = d.user_id
               WHERE d.user_id <> $2
                 AND d.last_seen_at > now() - make_interval(days => $4)
                 AND COALESCE((u.preferences #>> '{notifications,announcements}')::boolean, true)
                 AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = d.user_id)
           ),
           notification AS (
               INSERT INTO push_notifications (group_id, notification, expires_at)
               SELECT $1, $3, now() + make_interval(days => $5)
               WHERE EXISTS (SELECT 1 FROM recipients)
               RETURNING id
           )
           INSERT INTO push_deliveries (notification_id, device_id)
           SELECT n.id, r.id FROM notification n CROSS JOIN recipients r"#,
        group_id,
        author,
        Json(&notification) as _,
        DEVICE_TTL_DAYS,
        ANNOUNCEMENT_TTL_DAYS
    )
    .execute(&mut *conn)
    .await?;

    Ok(recorded.rows_affected() > 0)
}

/// Notifies the members whose schedule shows the lesson of a change to it,
/// except its author and whoever turned schedule changes off, while the
/// lesson is still ahead in the group's time zone. `course` is the course the
/// change applies to, if not the lesson's own. Says whether anyone is to be
/// told.
pub async fn announce_schedule_change(
    conn: &mut PgConnection,
    group_id: Uuid,
    author: Uuid,
    lesson_id: Uuid,
    week_start: NaiveDate,
    course_id: Option<Uuid>,
    change: LessonChange,
) -> sqlx::Result<bool> {
    let Some(planned) = sqlx::query!(
        r#"SELECT s.day, s.slot, s.duration, s.room, s.subject_id, s.is_dalton,
                  sub.name AS "subject?", c.id AS "course_id?", c.name AS "course?",
                  g.group_type = 'abitur' AS "schedules_courses_individually!"
           FROM schedules s
           JOIN groups g ON g.id = s.tenant_id
           LEFT JOIN subjects sub ON sub.id = s.subject_id
           LEFT JOIN courses c ON c.id = COALESCE($3, s.course_id) AND c.tenant_id = s.tenant_id
           WHERE s.id = $1 AND s.tenant_id = $2"#,
        lesson_id,
        group_id,
        course_id
    )
    .fetch_optional(&mut *conn)
    .await?
    else {
        return Ok(false);
    };

    let change = ScheduleChange {
        lesson_id,
        week_start,
        lesson: Lesson {
            day: planned.day,
            slot: planned.slot,
            duration: planned.duration,
            subject: if planned.is_dalton {
                Some(super::messages::DALTON_SUBJECT_KEY.to_owned())
            } else {
                planned.subject
            },
            course: planned.course,
            room: planned.room,
        },
        change,
    };
    // Whichever of the two days comes later, the lesson is over after it.
    let last_day = change.planned_date().max(change.date());

    let recorded = sqlx::query!(
        r#"WITH recipients AS (
               SELECT d.id
               FROM push_devices d
               JOIN user_roles ur ON ur.user_id = d.user_id AND ur.tenant_id = $1
               JOIN users u ON u.id = d.user_id
               WHERE d.user_id <> $2
                 AND d.last_seen_at > now() - make_interval(days => $5)
                 AND COALESCE((u.preferences #>> '{notifications,scheduleChanges}')::boolean, true)
                 AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = d.user_id)
                 -- As the member's schedule shows it: once they picked their
                 -- courses, a course's lesson is theirs only if they take the
                 -- course, and a subject's lesson only if they take one of
                 -- its courses, except in an Abitur group, where a lesson
                 -- without a course is the whole group's.
                 AND (
                     NOT ur.done_course_setup
                     OR CASE
                         WHEN $6::uuid IS NOT NULL THEN EXISTS (
                             SELECT 1 FROM user_courses uc
                             WHERE uc.user_id = d.user_id AND uc.course_id = $6
                         )
                         ELSE $7
                             OR $8::uuid IS NULL
                             OR NOT EXISTS (SELECT 1 FROM courses c WHERE c.subject_id = $8)
                             OR EXISTS (
                                 SELECT 1 FROM user_courses uc
                                 WHERE uc.user_id = d.user_id AND uc.subject_id = $8
                             )
                     END
                 )
           ),
           notification AS (
               INSERT INTO push_notifications (group_id, notification, expires_at)
               SELECT g.id, $3, ($4::date + 1)::timestamp AT TIME ZONE g.time_zone
               FROM groups g
               WHERE g.id = $1
                 AND ($4::date + 1)::timestamp AT TIME ZONE g.time_zone > now()
                 AND EXISTS (SELECT 1 FROM recipients)
               RETURNING id
           )
           INSERT INTO push_deliveries (notification_id, device_id)
           SELECT n.id, r.id FROM notification n CROSS JOIN recipients r"#,
        group_id,
        author,
        Json(Notification::ScheduleChange(change)) as _,
        last_day,
        DEVICE_TTL_DAYS,
        planned.course_id,
        planned.schedules_courses_individually,
        planned.subject_id
    )
    .execute(&mut *conn)
    .await?;

    Ok(recorded.rows_affected() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn change(day: Option<i32>) -> ScheduleChange {
        ScheduleChange {
            lesson_id: Uuid::nil(),
            week_start: NaiveDate::from_ymd_opt(2026, 10, 26).unwrap(),
            lesson: Lesson {
                day: 1,
                slot: 3,
                duration: 1,
                subject: Some("math".to_owned()),
                course: None,
                room: None,
            },
            change: LessonChange::Set(Substitution {
                day,
                ..Substitution::default()
            }),
        }
    }

    #[test]
    fn a_moved_lesson_opens_on_its_new_day() {
        let monday = NaiveDate::from_ymd_opt(2026, 10, 26).unwrap();
        let thursday = NaiveDate::from_ymd_opt(2026, 10, 29).unwrap();

        assert_eq!(change(None).date(), monday);
        assert_eq!(change(Some(4)).planned_date(), monday);
        assert_eq!(change(Some(4)).date(), thursday);
        assert_eq!(
            Notification::ScheduleChange(change(Some(4))).target(Uuid::nil()),
            PushTarget::ScheduleChange {
                group_id: Uuid::nil(),
                date: thursday
            }
        );
    }

    #[test]
    fn changes_to_the_same_lesson_and_week_share_a_tag() {
        let first = Notification::ScheduleChange(change(None));
        let second = Notification::ScheduleChange(change(Some(4)));
        let mut next_week = change(None);
        next_week.week_start = NaiveDate::from_ymd_opt(2026, 11, 2).unwrap();

        assert_eq!(first.tag(), second.tag());
        assert_ne!(first.tag(), Notification::ScheduleChange(next_week).tag());
        assert_eq!(first.collapse_id(), Some(first.tag()));
    }

    #[test]
    fn announcements_replace_nothing() {
        let announcement = Notification::Announcement {
            announcement_id: Uuid::nil(),
            content: "Bring your books".to_owned(),
        };

        assert_eq!(announcement.collapse_id(), None);
        assert!(announcement.tag().starts_with("announcement-"));
    }

    #[test]
    fn notifications_survive_storage() {
        let stored = Notification::ScheduleChange(change(Some(2)));
        let json = serde_json::to_value(&stored).unwrap();

        assert_eq!(json["kind"], "scheduleChange");
        assert_eq!(json["change"]["type"], "set");
        assert_eq!(
            serde_json::from_value::<Notification>(json).unwrap(),
            stored
        );
    }
}
