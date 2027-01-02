//! The group's tasks, and the user's own marks on them: completed, pinned,
//! archived.

use super::{AgentFile, Done, Tools, agent_files, moved_to};
use crate::{
    common::{patch, permission::Permission, validated_json::validated},
    error::{AppError, AppResult},
    identity::content_actor::ContentActor,
    items::{
        category::{ItemCategory, ItemType},
        dto::{CreateItemDto, ItemDto, ItemSubjectDto, UpdateItemDto},
        service::{GetItemsFilter, ItemsService},
        timing::{DueTimeDto, IndividualDatesDto},
    },
    schedule::subject_names::SubjectNames,
    user::{dto::VisibilityStatus, service::UserService},
};
use chrono::{NaiveDate, NaiveTime, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListTasksArgs {
    pub group_id: Uuid,
    /// The archive of past and completed tasks instead of the current ones.
    #[serde(default)]
    pub archived: bool,
    /// Every category when left out.
    #[schema(inline)]
    pub category: Option<ItemCategory>,
    /// Every type when left out.
    #[schema(inline)]
    pub r#type: Option<ItemType>,
    /// Every subject when left out.
    pub subject_id: Option<Uuid>,
    /// Only tasks due on this day or later, `YYYY-MM-DD`.
    pub due_from: Option<NaiveDate>,
    /// Only tasks due on this day or earlier, `YYYY-MM-DD`.
    pub due_until: Option<NaiveDate>,
    /// Only tasks the user has completed (`true`) or still has to do
    /// (`false`).
    pub completed: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TaskArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateTaskArgs {
    pub group_id: Uuid,
    #[schema(inline)]
    pub category: ItemCategory,
    /// Optional, and one that belongs to `category`. Assignments: homework,
    /// dalton, project, submission, preparation. Exams: written_exam, test,
    /// oral_exam, presentation, practical_exam.
    #[schema(inline)]
    pub r#type: Option<ItemType>,
    #[schema(min_length = 1, max_length = 60)]
    pub title: String,
    pub subject_id: Uuid,
    /// One of the subject's courses, when the task is for that course only.
    pub course_id: Option<Uuid>,
    #[schema(max_length = 1000)]
    pub description: Option<String>,
    /// The day the task is due (or the exam date), `YYYY-MM-DD`.
    pub due_date: NaiveDate,
    /// When on that day, if known.
    #[schema(inline)]
    pub due_time: Option<AgentDueTime>,
    /// For an oral exam, presentation or practical exam the students take in
    /// turns, each on a day of their own: `dueDate` is then the first of
    /// these days. Not together with `dueTime`.
    #[schema(inline)]
    pub individual_dates: Option<IndividualDatesDto>,
    /// How long an exam lasts, in steps of 5.
    #[schema(minimum = 5, maximum = 480)]
    pub length_minutes: Option<i16>,
    /// Only the user sees the task, nobody else in the group.
    #[serde(default)]
    pub private: bool,
    #[serde(default)]
    pub allow_duplicate: bool,
    #[serde(default)]
    pub allow_exam_conflict: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateTaskArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    #[schema(nullable = false, min_length = 1, max_length = 60)]
    pub title: Option<String>,
    /// One that belongs to the task's category; `null` clears the type.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(inline, value_type = Option<ItemType>)]
    pub r#type: Option<Option<ItemType>>,
    /// Moves the task to this subject, for everyone who takes it unless
    /// `courseId` is given too.
    #[schema(nullable = false)]
    pub subject_id: Option<Uuid>,
    /// One of the subject's courses, always with `subjectId`.
    #[schema(nullable = false)]
    pub course_id: Option<Uuid>,
    /// Blank removes the description.
    #[schema(nullable = false, max_length = 1000)]
    pub description: Option<String>,
    /// `YYYY-MM-DD`
    #[schema(nullable = false)]
    pub due_date: Option<NaiveDate>,
    /// When on its day the task is due; `null` clears it.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(inline, value_type = Option<AgentDueTime>)]
    pub due_time: Option<Option<AgentDueTime>>,
    /// The days of an exam the students take in turns, as in create_task;
    /// `null` clears them.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(inline, value_type = Option<IndividualDatesDto>)]
    pub individual_dates: Option<Option<IndividualDatesDto>>,
    /// How long an exam lasts, in steps of 5; `null` clears it.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<i16>, minimum = 5, maximum = 480)]
    pub length_minutes: Option<Option<i16>>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetTaskCompletedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub completed: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetTaskPinnedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub pinned: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetTaskArchivedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    /// `false` brings it back into the list, even when it would drop into the
    /// archive on its own.
    pub archived: bool,
}

/// When on its day a task is due.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AgentDueTime {
    /// In the subject's lesson that day, whichever period it falls in.
    Lesson,
    /// In a period of the day, 1 to 15.
    Period { period: i16 },
    /// At a time of day, `HH:MM`.
    Time { time: String },
}

impl From<DueTimeDto> for AgentDueTime {
    fn from(due_time: DueTimeDto) -> Self {
        match due_time {
            DueTimeDto::Lesson => Self::Lesson,
            DueTimeDto::Period { slot } => Self::Period { period: slot },
            DueTimeDto::Time { minutes } => Self::Time {
                time: format!("{:02}:{:02}", minutes / 60, minutes % 60),
            },
        }
    }
}

impl TryFrom<AgentDueTime> for DueTimeDto {
    type Error = AppError;

    fn try_from(due_time: AgentDueTime) -> AppResult<Self> {
        match due_time {
            AgentDueTime::Lesson => Ok(Self::Lesson),
            AgentDueTime::Period { period } => Ok(Self::Period { slot: period }),
            AgentDueTime::Time { time } => NaiveTime::parse_from_str(&time, "%H:%M")
                .ok()
                .and_then(|time| i16::try_from(time.num_seconds_from_midnight() / 60).ok())
                .map(|minutes| Self::Time { minutes })
                .ok_or_else(|| {
                    AppError::bad_request("Give the time of dueTime as HH:MM, such as 18:00.")
                }),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct AgentTask {
    pub id: Uuid,
    pub category: ItemCategory,
    pub r#type: Option<ItemType>,
    pub title: String,
    pub subject: String,
    pub course: Option<String>,
    pub description: String,
    pub due_date: NaiveDate,
    pub due_time: Option<AgentDueTime>,
    /// The students take the exam in turns, from `due_date` to its last day.
    pub individual_dates: Option<IndividualDatesDto>,
    pub length_minutes: Option<i16>,
    pub completed: bool,
    pub pinned: bool,
    /// The user moved it into their archive themselves.
    pub archived_by_user: bool,
    /// Only the user sees it, nobody else in the group.
    pub private: bool,
    /// A moderator's addition to the task.
    pub remark: String,
    pub created_by: Option<String>,
}

impl AgentTask {
    pub fn last_due_date(&self) -> NaiveDate {
        self.individual_dates
            .map_or(self.due_date, |dates| dates.latest_date)
    }
}

/// Which of the group's tasks to list; what is left out does not narrow.
#[derive(Debug, Default)]
pub(super) struct TaskFilter {
    pub archived: bool,
    pub category: Option<ItemCategory>,
    pub r#type: Option<ItemType>,
    pub subject_id: Option<Uuid>,
    pub due_from: Option<NaiveDate>,
    pub due_until: Option<NaiveDate>,
    pub completed: Option<bool>,
}

impl TaskFilter {
    /// Whether a task is due in the days asked for and in the state asked
    /// for. One with individual dates counts from its first to its last day.
    fn matches_dates_and_state(&self, task: &AgentTask) -> bool {
        self.due_from
            .is_none_or(|from| task.last_due_date() >= from)
            && self.due_until.is_none_or(|until| task.due_date <= until)
            && self.completed.is_none_or(|wanted| task.completed == wanted)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentTaskDetail {
    #[serde(flatten)]
    task: AgentTask,
    files: Vec<AgentFile>,
}

/// The user's own marks on tasks, in every group.
pub(super) struct TaskMarks {
    completed: HashSet<Uuid>,
    pinned: HashSet<Uuid>,
    archived: HashSet<Uuid>,
}

impl TaskMarks {
    pub(super) fn task(
        &self,
        item: ItemDto,
        due_date: NaiveDate,
        names: SubjectNames,
    ) -> AgentTask {
        AgentTask {
            completed: self.completed.contains(&item.id),
            pinned: self.pinned.contains(&item.id),
            archived_by_user: self.archived.contains(&item.id),
            private: item.private,
            id: item.id,
            category: item.category,
            r#type: item.r#type,
            title: item.title,
            subject: names.subject(&item.subject_name),
            course: item
                .course_name
                .as_deref()
                .map(|course| names.course(course)),
            description: item.description,
            due_date,
            due_time: item.due_time.map(AgentDueTime::from),
            individual_dates: item.individual_dates,
            length_minutes: item.length_mins,
            remark: item.editor_note,
            created_by: item.created_by_name,
        }
    }
}

impl Tools<'_> {
    pub(super) async fn task_marks(&self) -> AppResult<TaskMarks> {
        let users = UserService::from_state(self.state);
        let user_id = self.user_id();
        let (checks, pins, visibility) = tokio::try_join!(
            users.get_checks(user_id),
            users.get_pins(user_id),
            users.get_visibility(user_id),
        )?;
        Ok(TaskMarks {
            completed: checks.item_ids.into_iter().collect(),
            pinned: pins.item_ids.into_iter().collect(),
            archived: visibility.archived.into_iter().collect(),
        })
    }

    /// The group's tasks as the app lists them, with the user's marks.
    pub(super) async fn tasks_of(
        &self,
        group_id: Uuid,
        filter: TaskFilter,
        marks: &TaskMarks,
        names: SubjectNames,
    ) -> AppResult<Vec<AgentTask>> {
        let shown = GetItemsFilter {
            category: filter.category,
            r#type: filter.r#type,
            archived: filter.archived,
            // The service would keep pinned tasks of other subjects, as the
            // app's list does.
            subject_id: None,
            hide_checked: false,
            personalized: true,
        };
        let mut list = ItemsService::from_state(self.state)
            .get_items(group_id, self.user_id(), shown, false)
            .await?;
        if let Some(subject_id) = filter.subject_id {
            list.items
                .retain(|item| item.subject_id == Some(subject_id));
        }
        let due_dates = self
            .local_dates(
                group_id,
                &list
                    .items
                    .iter()
                    .map(|item| item.due_date)
                    .collect::<Vec<_>>(),
            )
            .await?;

        Ok(list
            .items
            .into_iter()
            .zip(due_dates)
            .map(|(item, due_date)| marks.task(item, due_date, names))
            .filter(|task| filter.matches_dates_and_state(task))
            .collect())
    }

    pub(super) async fn list_tasks(&self, args: ListTasksArgs) -> AppResult<Vec<AgentTask>> {
        let group = self.group(args.group_id).await?;
        let filter = TaskFilter {
            archived: args.archived,
            category: args.category,
            r#type: args.r#type,
            subject_id: args.subject_id,
            due_from: args.due_from,
            due_until: args.due_until,
            completed: args.completed,
        };
        let (marks, names) = tokio::try_join!(self.task_marks(), self.subject_names())?;
        self.tasks_of(group.tenant_id, filter, &marks, names).await
    }

    pub(super) async fn get_task(&self, args: TaskArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let items = ItemsService::from_state(self.state);
        let (mut item, marks, names) = tokio::try_join!(
            items.get_item_by_id(group.tenant_id, self.user_id(), args.task_id, false,),
            self.task_marks(),
            self.subject_names(),
        )?;
        let due_date = self
            .local_dates(group.tenant_id, &[item.due_date])
            .await?
            .pop()
            .unwrap_or_else(|| item.due_date.date_naive());
        let files = agent_files(std::mem::take(&mut item.attachments));

        Ok(AgentTaskDetail {
            task: marks.task(item, due_date, names),
            files,
        })
    }

    pub(super) async fn create_task(&self, args: CreateTaskArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        group.require(Permission::CreateItems)?;
        let dto = CreateItemDto {
            category: args.category,
            r#type: args.r#type,
            title: args.title,
            subject: ItemSubjectDto::Group {
                subject_id: args.subject_id,
                course_id: args.course_id,
            },
            description: args.description,
            attachment_ids: Vec::new(),
            due_date: self.end_of_day(group.tenant_id, args.due_date).await?,
            due_time: args.due_time.map(DueTimeDto::try_from).transpose()?,
            individual_dates: args.individual_dates,
            length_mins: args.length_minutes,
            private: args.private,
            confirm_duplicate: args.allow_duplicate,
            confirm_exam_conflict: args.allow_exam_conflict,
        };
        validated(&dto)?;

        let id = ItemsService::from_state(self.state)
            .create_item(group.tenant_id, ContentActor::from_context(&group)?, &dto)
            .await?;
        Ok(Done { id })
    }

    pub(super) async fn update_task(&self, args: UpdateTaskArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let subject = moved_to(args.subject_id, args.course_id)?;
        let due_time = match args.due_time {
            Some(due_time) => Some(due_time.map(DueTimeDto::try_from).transpose()?),
            None => None,
        };
        let due_date = match args.due_date {
            Some(day) => Some(self.end_of_day(group.tenant_id, day).await?),
            None => None,
        };
        let dto = UpdateItemDto {
            title: args.title,
            r#type: args.r#type,
            subject,
            description: args.description,
            due_date,
            due_time,
            individual_dates: args.individual_dates,
            length_mins: args.length_minutes,
            // Who sees a task is for the user to change, in the app.
            private: None,
            confirm_duplicate: false,
            confirm_exam_conflict: false,
            // An assistant names only the fields it changes.
            revision: None,
        };
        validated(&dto)?;

        ItemsService::from_state(self.state)
            .update_item(
                group.tenant_id,
                args.task_id,
                ContentActor::from_context(&group)?,
                &dto,
            )
            .await?;
        Ok(Done { id: args.task_id })
    }

    pub(super) async fn set_task_completed(&self, args: SetTaskCompletedArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let users = UserService::from_state(self.state);
        if args.completed {
            users
                .check_item(group.tenant_id, args.task_id, self.user_id())
                .await?;
        } else {
            users
                .uncheck_item(group.tenant_id, args.task_id, self.user_id())
                .await?;
        }
        Ok(Done { id: args.task_id })
    }

    pub(super) async fn set_task_pinned(&self, args: SetTaskPinnedArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let users = UserService::from_state(self.state);
        if args.pinned {
            users
                .pin_item(group.tenant_id, args.task_id, self.user_id())
                .await?;
        } else {
            users
                .unpin_item(group.tenant_id, args.task_id, self.user_id())
                .await?;
        }
        Ok(Done { id: args.task_id })
    }

    /// Bringing a task back drops the user's own placement first; one that
    /// would still drop into the archive on its own (past and completed, as
    /// the user's settings decide) is then kept in the list explicitly, as
    /// the app does.
    pub(super) async fn set_task_archived(&self, args: SetTaskArchivedArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let users = UserService::from_state(self.state);
        let user_id = self.user_id();
        if args.archived {
            users
                .set_visibility(
                    group.tenant_id,
                    args.task_id,
                    user_id,
                    VisibilityStatus::Archived,
                )
                .await?;
            return Ok(Done { id: args.task_id });
        }

        users
            .remove_visibility(group.tenant_id, args.task_id, user_id)
            .await?;
        let archive = ItemsService::from_state(self.state)
            .get_items(
                group.tenant_id,
                user_id,
                GetItemsFilter {
                    category: None,
                    r#type: None,
                    archived: true,
                    subject_id: None,
                    hide_checked: false,
                    personalized: false,
                },
                false,
            )
            .await?;
        if archive.items.iter().any(|item| item.id == args.task_id) {
            users
                .set_visibility(
                    group.tenant_id,
                    args.task_id,
                    user_id,
                    VisibilityStatus::Kept,
                )
                .await?;
        }
        Ok(Done { id: args.task_id })
    }
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    fn day(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    pub fn task(due_date: &str, last_date: Option<&str>) -> AgentTask {
        AgentTask {
            id: Uuid::nil(),
            category: ItemCategory::Exam,
            r#type: Some(ItemType::OralExam),
            title: "Faust".to_owned(),
            subject: "Deutsch".to_owned(),
            course: None,
            description: String::new(),
            due_date: day(due_date),
            due_time: None,
            individual_dates: last_date.map(|last| IndividualDatesDto {
                latest_date: day(last),
                in_lessons: true,
            }),
            length_minutes: None,
            completed: false,
            pinned: false,
            archived_by_user: false,
            private: false,
            remark: String::new(),
            created_by: None,
        }
    }

    fn due_between(from: &str, until: &str) -> TaskFilter {
        TaskFilter {
            due_from: Some(day(from)),
            due_until: Some(day(until)),
            ..TaskFilter::default()
        }
    }

    #[test]
    fn a_due_date_filter_includes_both_of_its_days() {
        let week = due_between("2026-11-23", "2026-11-27");
        for (due_date, expected) in [
            ("2026-11-22", false),
            ("2026-11-23", true),
            ("2026-11-27", true),
            ("2026-11-28", false),
        ] {
            assert_eq!(
                week.matches_dates_and_state(&task(due_date, None)),
                expected,
                "{due_date}"
            );
        }
    }

    #[test]
    fn an_exam_taken_in_turns_is_due_on_each_of_its_days() {
        let exam = task("2026-11-20", Some("2026-11-30"));
        assert!(due_between("2026-11-23", "2026-11-27").matches_dates_and_state(&exam));
        assert!(!due_between("2026-12-01", "2026-12-04").matches_dates_and_state(&exam));
        assert!(!due_between("2026-11-16", "2026-11-19").matches_dates_and_state(&exam));
    }

    #[test]
    fn completed_narrows_to_one_state_only_when_given() {
        let open = task("2026-11-23", None);
        let only = |completed| TaskFilter {
            completed,
            ..TaskFilter::default()
        };
        assert!(only(None).matches_dates_and_state(&open));
        assert!(only(Some(false)).matches_dates_and_state(&open));
        assert!(!only(Some(true)).matches_dates_and_state(&open));
    }

    #[test]
    fn due_times_read_as_hours_and_minutes_and_back() {
        for (stored, json) in [
            (DueTimeDto::Lesson, r#"{"kind":"lesson"}"#),
            (
                DueTimeDto::Period { slot: 4 },
                r#"{"kind":"period","period":4}"#,
            ),
            (
                DueTimeDto::Time { minutes: 485 },
                r#"{"kind":"time","time":"08:05"}"#,
            ),
        ] {
            let shown = AgentDueTime::from(stored);
            assert_eq!(serde_json::to_string(&shown).unwrap(), json);
            assert_eq!(DueTimeDto::try_from(shown).unwrap(), stored);
        }
        for time in ["24:00", "6 pm", ""] {
            let due_time = AgentDueTime::Time {
                time: time.to_owned(),
            };
            assert!(DueTimeDto::try_from(due_time).is_err(), "{time}");
        }
    }

    #[test]
    fn an_update_tells_a_cleared_field_from_one_left_out() {
        let ids = r#""groupId":"00000000-0000-0000-0000-000000000001","taskId":"00000000-0000-0000-0000-000000000002""#;
        let read = |fields: &str| {
            serde_json::from_str::<UpdateTaskArgs>(&format!("{{{ids}{fields}}}")).unwrap()
        };
        assert_eq!(read("").due_time, None);
        assert_eq!(read(r#","dueTime":null"#).due_time, Some(None));
        assert_eq!(
            read(r#","lengthMinutes":90"#).length_minutes,
            Some(Some(90))
        );
    }
}
