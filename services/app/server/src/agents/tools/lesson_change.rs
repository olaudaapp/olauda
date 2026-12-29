//! A lesson's change for one week: cancelled, moved within the week or in
//! another room, for everyone who has the lesson.
//!
//! A lesson has at most one change a week, which the app shows before it is
//! edited. An assistant may not have seen it, so a change here adds to the one
//! there is, and is refused where it would replace what someone else entered
//! for other courses.

use super::{Done, Tools};
use crate::{
    common::{
        group_type::GroupType,
        permission::Permission,
        school_week::{SchoolDays, WeekStart},
    },
    error::{AppError, AppResult},
    group::{admin::service::GroupAdminService, dto::ScheduleSubDto, service::GroupService},
    schedule::{
        dto::{CourseDto, LessonDto, SubstitutionDto},
        service::{GroupSchedule, ScheduleService},
        timetable::{monday_of, takes_place_in_week, weekday_of, weeks_between},
    },
};
use chrono::NaiveDate;
use serde::Deserialize;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Default, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChangeLessonArgs {
    pub group_id: Uuid,
    /// As get_day gives it.
    pub lesson_id: Uuid,
    /// The day get_day shows the lesson on, `YYYY-MM-DD`. Only this week's
    /// lesson changes.
    pub date: NaiveDate,
    /// The lesson doesn't take place.
    #[serde(default)]
    pub cancelled: bool,
    /// Moves the lesson to this school day of the same week, `YYYY-MM-DD`.
    pub new_date: Option<NaiveDate>,
    /// Moves the lesson to start in this period.
    #[schema(minimum = 1)]
    pub new_period: Option<i32>,
    #[schema(min_length = 1, max_length = 100)]
    pub new_room: Option<String>,
    /// Takes the lesson's change back, so it takes place as scheduled.
    #[serde(default)]
    pub as_scheduled: bool,
    /// The one course the change is for, when every course of the subject has
    /// the lesson.
    pub course_id: Option<Uuid>,
    /// The change is for every course of the subject.
    #[serde(default)]
    pub all_courses: bool,
}

/// What an assistant asks for: exactly one of these.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Wanted {
    Cancelled,
    AsScheduled,
    Different {
        weekday: Option<i32>,
        period: Option<i32>,
        room: Option<String>,
    },
}

impl Wanted {
    fn of(args: &ChangeLessonArgs, school_days: &SchoolDays) -> AppResult<Self> {
        let different =
            args.new_date.is_some() || args.new_period.is_some() || args.new_room.is_some();
        match (args.cancelled, args.as_scheduled, different) {
            (true, false, false) => Ok(Self::Cancelled),
            (false, true, false) => Ok(Self::AsScheduled),
            (false, false, true) => Ok(Self::Different {
                weekday: args
                    .new_date
                    .map(|day| school_day_in_week_of(args.date, day, school_days))
                    .transpose()?,
                period: args.new_period,
                room: args.new_room.as_deref().map(named_room).transpose()?,
            }),
            _ => Err(AppError::bad_request(
                "Give either cancelled, asScheduled, or what is different: newDate, newPeriod, newRoom.",
            )),
        }
    }

    const fn moves(&self) -> bool {
        matches!(
            self,
            Self::Different {
                weekday: Some(_),
                ..
            } | Self::Different {
                period: Some(_),
                ..
            }
        )
    }
}

fn school_day_in_week_of(
    date: NaiveDate,
    day: NaiveDate,
    school_days: &SchoolDays,
) -> AppResult<i32> {
    let weekday = weekday_of(day);
    if monday_of(day) != monday_of(date) || !school_days.contains(weekday) {
        return Err(AppError::bad_request(
            "A lesson can only move to a day of its own week that the group has school on. get_schedule has the school weekdays.",
        ));
    }
    Ok(weekday)
}

fn named_room(room: &str) -> AppResult<String> {
    match room.trim() {
        "" => Err(AppError::bad_request("newRoom is empty.")),
        room => Ok(room.to_owned()),
    }
}

/// What a lesson's change holds; what is `None` stays as scheduled.
#[derive(Debug, Default, PartialEq, Eq)]
struct Change {
    cancelled: bool,
    weekday: Option<i32>,
    period: Option<i32>,
    periods: Option<i32>,
    subject: Option<String>,
    room: Option<String>,
}

impl Change {
    /// The lesson's change once the wanted one is added to the `current` one.
    fn after(
        lesson: &LessonDto,
        current: Option<&SubstitutionDto>,
        wanted: Wanted,
    ) -> AppResult<Self> {
        let (weekday, period, room) = match wanted {
            Wanted::AsScheduled => return Ok(Self::default()),
            // As in the app, a cancellation holds nothing else.
            Wanted::Cancelled => {
                return Ok(Self {
                    cancelled: true,
                    ..Self::default()
                });
            }
            Wanted::Different {
                weekday,
                period,
                room,
            } => (weekday, period, room),
        };
        if current.is_some_and(|change| change.cancelled) {
            return Err(AppError::bad_request(
                "The lesson is cancelled that week. If it takes place after all, take that back with asScheduled first.",
            ));
        }

        let current = current.cloned();
        let (current_day, current_period, periods, subject, current_room) =
            current.map_or_else(Default::default, |change| {
                (
                    change.day,
                    change.slot,
                    change.duration,
                    change.subject,
                    change.room,
                )
            });
        Ok(Self {
            cancelled: false,
            weekday: weekday.or(current_day).filter(|day| *day != lesson.day),
            period: period
                .or(current_period)
                .filter(|slot| *slot != lesson.slot),
            periods,
            subject,
            room: room
                .or(current_room)
                .filter(|room| Some(room) != lesson.room.as_ref()),
        })
    }

    /// The last period of the lesson with this change.
    fn last_period(&self, lesson: &LessonDto) -> i32 {
        let starts = self.period.unwrap_or(lesson.slot);
        starts + self.periods.unwrap_or(lesson.duration).max(1) - 1
    }
}

/// The lesson as it is in the week of `date`, on which it has to take place,
/// be it moved there by the change it has.
fn lesson_on<'a>(
    date: NaiveDate,
    id: Uuid,
    schedule: &'a GroupSchedule,
    change: Option<&SubstitutionDto>,
) -> AppResult<&'a LessonDto> {
    let mut versions = schedule
        .lessons
        .iter()
        .filter(|lesson| lesson.id == id)
        .peekable();
    if versions.peek().is_none() {
        return Err(AppError::not_found(
            "Lesson not found. get_day has the lessons.",
        ));
    }
    let weekday = weekday_of(date);
    versions
        .filter(|lesson| {
            weekday == lesson.day || change.and_then(|change| change.day) == Some(weekday)
        })
        .find(|lesson| takes_place_in_week(lesson, &schedule.timetables, monday_of(date)))
        .ok_or_else(|| {
            AppError::bad_request("The lesson isn't on that day. get_day shows when it is.")
        })
}

/// The course a change is for; none means everyone who has the lesson. A
/// lesson every course of its subject has needs to be told which is meant,
/// since the user usually speaks of their own.
fn course_meant(
    lesson: &LessonDto,
    subject_courses: &[CourseDto],
    args: &ChangeLessonArgs,
) -> AppResult<Option<Uuid>> {
    match (lesson.course_id, args.course_id, args.all_courses) {
        (_, Some(_), true) => Err(AppError::bad_request(
            "Give either courseId or allCourses, not both.",
        )),
        (Some(own), Some(other), false) if own != other => {
            Err(AppError::bad_request("Another course has this lesson."))
        }
        (Some(own), ..) => Ok(Some(own)),
        (None, Some(course_id), false) => Ok(Some(course_id)),
        (None, None, all_courses) if all_courses || subject_courses.len() <= 1 => Ok(None),
        (None, None, _) => Err(AppError::bad_request(
            "Every course of the subject has this lesson. Give courseId when only one course is meant, or allCourses when all of them are.",
        )),
    }
}

/// Refuses to replace a change that is for others than the new one.
fn ensure_same_course(
    lesson: &LessonDto,
    current: Option<&SubstitutionDto>,
    course_id: Option<Uuid>,
) -> AppResult<()> {
    let Some(current) = current else {
        return Ok(());
    };
    let changed_for = current.course_id.or(lesson.course_id);
    if changed_for == course_id {
        return Ok(());
    }
    let whom = changed_for.map_or_else(
        || "allCourses".to_owned(),
        |course_id| format!("courseId {course_id}"),
    );
    Err(AppError::bad_request(format!(
        "That week the lesson already has a change for {whom}, and it can have only one. Ask the user before replacing it: take it back with asScheduled and {whom}, then make the new one."
    )))
}

impl Tools<'_> {
    pub(super) async fn change_lesson(&self, args: ChangeLessonArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        group.require(Permission::ManageScheduleChanges)?;
        let monday = monday_of(args.date);

        let groups = GroupService::from_state(self.state);
        let schedules = ScheduleService::from_state(self.state);
        let (summary, schedule, subs, subjects) = tokio::try_join!(
            groups.get_group(&group),
            schedules.group_schedule(group.tenant_id),
            schedules.get_subs(group.tenant_id, weeks_between(monday, monday)),
            schedules.get_subjects(group.tenant_id),
        )?;
        let timetable = schedule.timetables.on(args.date);
        let wanted = Wanted::of(&args, &timetable.school_days)?;
        let current = subs.iter().find(|sub| sub.lesson_id == args.lesson_id);
        let lesson = lesson_on(args.date, args.lesson_id, &schedule, current)?.clone();
        // As in the app: such a group runs too many courses side by side for
        // one to move.
        if wanted.moves() && summary.group_type == GroupType::Abitur {
            return Err(AppError::bad_request(
                "Lessons of an Abitur group can be cancelled or change rooms, but not move.",
            ));
        }

        let subject_courses = subjects
            .iter()
            .find(|subject| Some(subject.id) == lesson.subject_id)
            .map_or(&[][..], |subject| subject.courses.as_slice());
        let course_id = course_meant(&lesson, subject_courses, &args)?;
        ensure_same_course(&lesson, current, course_id)?;

        let moves = wanted.moves();
        let change = Change::after(&lesson, current, wanted)?;
        let periods_per_day = timetable.config.total_slots;
        if moves && change.last_period(&lesson) > periods_per_day {
            return Err(AppError::bad_request(format!(
                "The lesson would end after the day's last period, {periods_per_day}."
            )));
        }

        let admin = GroupAdminService::from_state(self.state);
        let user_id = self.user_id();
        if change != Change::default() {
            let week_start = WeekStart::try_from(monday).map_err(AppError::bad_request)?;
            let dto = ScheduleSubDto {
                lesson_id: lesson.id,
                week_start,
                course_id,
                day: change.weekday,
                slot: change.period,
                duration: change.periods,
                subject: change.subject,
                room: change.room,
                cancelled: Some(change.cancelled),
            };
            admin
                .save_schedule_sub(group.tenant_id, user_id, dto)
                .await?;
        } else if let Some(current) = current {
            admin
                .delete_schedule_sub(group.tenant_id, user_id, current.id)
                .await?;
        }
        Ok(Done { id: lesson.id })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{DateTime, Utc};

    const OWN_COURSE: Uuid = Uuid::from_u128(1);
    const OTHER_COURSE: Uuid = Uuid::from_u128(2);

    fn day(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    /// Monday, periods 3 and 4, in room A1.
    fn lesson(course_id: Option<Uuid>) -> LessonDto {
        LessonDto {
            id: Uuid::from_u128(10),
            day: 1,
            slot: 3,
            duration: 2,
            room: Some("A1".to_owned()),
            subject_id: Some(Uuid::from_u128(20)),
            subject_name: Some("english".to_owned()),
            course_id,
            course_name: None,
            is_dalton: false,
            ab_week: None,
            valid_from: None,
            valid_until: None,
        }
    }

    fn current(course_id: Option<Uuid>) -> SubstitutionDto {
        SubstitutionDto {
            id: Uuid::from_u128(30),
            lesson_id: Uuid::from_u128(10),
            course_id,
            week_start: day("2026-11-23"),
            day: Some(3),
            slot: None,
            duration: Some(1),
            subject: None,
            room: None,
            cancelled: false,
            created_at: DateTime::<Utc>::UNIX_EPOCH,
        }
    }

    fn args() -> ChangeLessonArgs {
        ChangeLessonArgs {
            date: day("2026-11-23"),
            ..ChangeLessonArgs::default()
        }
    }

    fn room(name: &str) -> Wanted {
        Wanted::Different {
            weekday: None,
            period: None,
            room: Some(name.to_owned()),
        }
    }

    fn moved_to(weekday: i32) -> Wanted {
        Wanted::Different {
            weekday: Some(weekday),
            period: None,
            room: None,
        }
    }

    fn courses() -> Vec<CourseDto> {
        [OWN_COURSE, OTHER_COURSE]
            .map(|id| CourseDto {
                id,
                name: "E".to_owned(),
                course_type: None,
            })
            .into()
    }

    #[test]
    fn one_kind_of_change_is_asked_for_at_a_time() {
        assert!(Wanted::of(&args(), &SchoolDays::default()).is_err());
        let cancelled = ChangeLessonArgs {
            cancelled: true,
            ..args()
        };
        assert_eq!(
            Wanted::of(&cancelled, &SchoolDays::default()).unwrap(),
            Wanted::Cancelled
        );
        let contradictory = ChangeLessonArgs {
            new_room: Some("B2".to_owned()),
            ..cancelled
        };
        assert!(Wanted::of(&contradictory, &SchoolDays::default()).is_err());
    }

    #[test]
    fn a_lesson_moves_only_to_a_school_day_of_its_week() {
        let to = |new_date, school_days: &SchoolDays| {
            let args = ChangeLessonArgs {
                new_date: Some(day(new_date)),
                ..args()
            };
            Wanted::of(&args, school_days)
        };
        let monday_to_friday = SchoolDays::default();
        assert_eq!(to("2026-11-27", &monday_to_friday).unwrap(), moved_to(5));
        assert!(to("2026-11-28", &monday_to_friday).is_err());
        assert!(to("2026-11-30", &monday_to_friday).is_err());

        let with_saturday = SchoolDays::try_from(vec![1, 2, 3, 4, 6]).unwrap();
        assert_eq!(to("2026-11-28", &with_saturday).unwrap(), moved_to(6));
        assert!(to("2026-11-27", &with_saturday).is_err());
    }

    #[test]
    fn a_change_adds_to_the_one_there_is() {
        let change = Change::after(&lesson(None), Some(&current(None)), room("B2")).unwrap();
        assert_eq!(
            change,
            Change {
                weekday: Some(3),
                periods: Some(1),
                room: Some("B2".to_owned()),
                ..Change::default()
            }
        );
        assert_eq!(change.last_period(&lesson(None)), 3);
    }

    #[test]
    fn moving_a_lesson_back_leaves_no_change() {
        let mut moved = current(None);
        moved.duration = None;
        let change = Change::after(&lesson(None), Some(&moved), moved_to(1)).unwrap();
        assert_eq!(change, Change::default());
        let same_room = Change::after(&lesson(None), None, room("A1")).unwrap();
        assert_eq!(same_room, Change::default());
    }

    #[test]
    fn a_cancelled_lesson_stays_cancelled_until_that_is_taken_back() {
        let mut cancelled = current(None);
        cancelled.cancelled = true;
        assert!(Change::after(&lesson(None), Some(&cancelled), room("B2")).is_err());
        assert_eq!(
            Change::after(&lesson(None), Some(&cancelled), Wanted::AsScheduled).unwrap(),
            Change::default()
        );
    }

    #[test]
    fn a_lesson_of_every_course_needs_to_be_told_whom_it_changes_for() {
        let shared = lesson(None);
        let for_course = |course_id, all_courses| ChangeLessonArgs {
            course_id,
            all_courses,
            ..args()
        };
        let meant = |args: &ChangeLessonArgs| course_meant(&shared, &courses(), args);

        assert!(meant(&for_course(None, false)).is_err());
        assert!(meant(&for_course(Some(OWN_COURSE), true)).is_err());
        assert_eq!(meant(&for_course(None, true)).unwrap(), None);
        assert_eq!(
            meant(&for_course(Some(OWN_COURSE), false)).unwrap(),
            Some(OWN_COURSE)
        );
        assert_eq!(
            course_meant(&shared, &[], &for_course(None, false)).unwrap(),
            None
        );

        let own = lesson(Some(OWN_COURSE));
        assert_eq!(
            course_meant(&own, &courses(), &for_course(None, false)).unwrap(),
            Some(OWN_COURSE)
        );
        assert!(course_meant(&own, &courses(), &for_course(Some(OTHER_COURSE), false)).is_err());
    }

    #[test]
    fn a_change_for_others_is_not_replaced() {
        let shared = lesson(None);
        let theirs = current(Some(OTHER_COURSE));
        assert!(ensure_same_course(&shared, Some(&theirs), Some(OTHER_COURSE)).is_ok());
        assert!(ensure_same_course(&shared, Some(&theirs), Some(OWN_COURSE)).is_err());
        assert!(ensure_same_course(&shared, Some(&theirs), None).is_err());
        assert!(ensure_same_course(&shared, None, None).is_ok());

        // A lesson of one course has its change for that course, named or not.
        let own = lesson(Some(OWN_COURSE));
        assert!(ensure_same_course(&own, Some(&current(None)), Some(OWN_COURSE)).is_ok());
    }
}
