//! The tools an AI assistant may call, and what each one does for the user.
//!
//! Each runs through the same services and permission checks as the app, in
//! the group's context as the member the user is. Reading needs no more than
//! a connection; every change needs the user's consent to changes and is
//! counted against the assistant's budget. Nothing deletes, and nothing
//! reaches the account or another member.

use super::{caller::AgentCaller, limits::RetryAfter};
use crate::{
    announcements::service::AnnouncementService,
    common::{
        content_actor::ContentActor,
        extractors::{Reach, TenantContext},
        permission::Permission,
        role::Role,
        school_week::WeekStart,
    },
    error::{AppError, AppResult},
    group::service::GroupService,
    items::{
        dto::{CreateItemDto, ItemSubjectDto, UpdateItemDto},
        item_type::ItemType,
        service::{GetItemsFilter, ItemsService},
    },
    schedule::{dto::ScheduleSubsQuery, service::ScheduleService},
    state::AppState,
    user::service::UserService,
};
use chrono::{DateTime, Datelike, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::value::RawValue;
use std::collections::HashSet;
use utoipa::{
    PartialSchema, ToSchema,
    openapi::{RefOr, schema::Schema},
};
use uuid::Uuid;
use validator::Validate;

/// What an assistant learns when it connects.
pub const INSTRUCTIONS: &str = "Olauda organizes a school class or study group: its tasks \
(homework, Dalton tasks and exams), its weekly schedule and its announcements. Start with \
list_groups to find the group the user means; every other tool takes its id. Dates are days \
in the group's time zone. You act as the user, with their permissions in each group.";

/// How many weeks of schedule changes the schedule shows, this one included.
const SCHEDULE_CHANGE_WEEKS: u64 = 3;

/// The prefix of a subject the app names in the user's language.
const SUBJECT_KEY_PREFIX: &str = "courses.subjects.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tool {
    ListGroups,
    ListTasks,
    GetSchedule,
    ListSubjects,
    ListAnnouncements,
    CreateTask,
    UpdateTask,
    SetTaskCompleted,
}

impl Tool {
    pub const ALL: [Self; 8] = [
        Self::ListGroups,
        Self::ListTasks,
        Self::GetSchedule,
        Self::ListSubjects,
        Self::ListAnnouncements,
        Self::CreateTask,
        Self::UpdateTask,
        Self::SetTaskCompleted,
    ];

    pub const fn name(self) -> &'static str {
        match self {
            Self::ListGroups => "list_groups",
            Self::ListTasks => "list_tasks",
            Self::GetSchedule => "get_schedule",
            Self::ListSubjects => "list_subjects",
            Self::ListAnnouncements => "list_announcements",
            Self::CreateTask => "create_task",
            Self::UpdateTask => "update_task",
            Self::SetTaskCompleted => "set_task_completed",
        }
    }

    pub const fn title(self) -> &'static str {
        match self {
            Self::ListGroups => "List Groups",
            Self::ListTasks => "List Tasks",
            Self::GetSchedule => "Get Schedule",
            Self::ListSubjects => "List Subjects",
            Self::ListAnnouncements => "List Announcements",
            Self::CreateTask => "Create Task",
            Self::UpdateTask => "Update Task",
            Self::SetTaskCompleted => "Check Off Task",
        }
    }

    pub const fn description(self) -> &'static str {
        match self {
            Self::ListGroups => {
                "The groups the user is a member of, with their ids and the user's role in each."
            }
            Self::ListTasks => {
                "The group's current tasks (or its archive), ordered by date, with whether the user has completed each. Leaves out tasks of courses the user doesn't take."
            }
            Self::GetSchedule => {
                "The group's weekly schedule: when periods start, each lesson by weekday (1 = Monday) and period, and the changes of the next weeks."
            }
            Self::ListSubjects => {
                "The group's subjects and their courses, with the ids create_task needs."
            }
            Self::ListAnnouncements => "The group's announcements, newest first.",
            Self::CreateTask => {
                "Adds a task to the group for everyone in it, due on the given day. Use list_subjects for the subject. Refused when the same kind of task exists for the subject on that day, unless allowDuplicate is set."
            }
            Self::UpdateTask => {
                "Changes the title, description or date of a task. Only the fields given change."
            }
            Self::SetTaskCompleted => {
                "Checks a task off for the user, or marks it open again. Only the user's own state changes."
            }
        }
    }

    /// Whether it changes anything, which needs the user's consent and
    /// counts against the assistant's budget for changes.
    pub const fn changes(self) -> bool {
        matches!(
            self,
            Self::CreateTask | Self::UpdateTask | Self::SetTaskCompleted
        )
    }

    /// Calling it again with the same arguments changes nothing more.
    pub const fn idempotent(self) -> bool {
        !matches!(self, Self::CreateTask)
    }

    pub fn input_schema(self) -> RefOr<Schema> {
        match self {
            Self::ListGroups => NoArgs::schema(),
            Self::ListTasks => ListTasksArgs::schema(),
            Self::GetSchedule | Self::ListSubjects | Self::ListAnnouncements => GroupArgs::schema(),
            Self::CreateTask => CreateTaskArgs::schema(),
            Self::UpdateTask => UpdateTaskArgs::schema(),
            Self::SetTaskCompleted => SetTaskCompletedArgs::schema(),
        }
    }

    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tool| tool.name() == name)
    }

    /// The tools of a connection: the changing ones only with consent.
    pub fn available_to(caller: &AgentCaller) -> impl Iterator<Item = Self> {
        let may_write = caller.may_write;
        Self::ALL
            .into_iter()
            .filter(move |tool| may_write || !tool.changes())
    }
}

/// Why a tool did not do what it was asked, worded for the assistant.
#[derive(Debug)]
pub enum ToolFailure {
    /// The arguments do not fit the tool's schema.
    Arguments(String),
    NotGranted,
    TooManyChanges(RetryAfter),
    Refused(AppError),
}

impl ToolFailure {
    pub fn explain(&self) -> String {
        match self {
            Self::Arguments(detail) => format!("The arguments don't fit the tool: {detail}"),
            Self::NotGranted => "The user connected Olauda for reading only. They can allow changes by connecting it again.".to_owned(),
            Self::TooManyChanges(RetryAfter(wait)) => format!(
                "Too many changes for now. Try again in {} seconds.",
                wait.as_secs().max(1)
            ),
            // Failures of Olauda itself go to the log, not the assistant.
            Self::Refused(AppError::Internal(_) | AppError::Database(_)) => {
                "Olauda couldn't do this right now. Try again later.".to_owned()
            }
            Self::Refused(error) => error.to_string(),
        }
    }
}

impl From<AppError> for ToolFailure {
    fn from(error: AppError) -> Self {
        if let AppError::Internal(e) = &error {
            tracing::error!("Agent tool failed: {e:#}");
        } else if let AppError::Database(e) = &error {
            tracing::error!("Agent tool failed: {e}");
        }
        Self::Refused(error)
    }
}

/// Runs the tool and serializes what it found or did.
pub async fn call(
    state: &AppState,
    caller: &AgentCaller,
    tool: Tool,
    arguments: Option<&RawValue>,
) -> Result<String, ToolFailure> {
    if tool.changes() {
        if !caller.may_write {
            return Err(ToolFailure::NotGranted);
        }
        state
            .agent_limits
            .check_change(&caller.key())
            .map_err(ToolFailure::TooManyChanges)?;
    }

    let tools = Tools { state, caller };
    match tool {
        Tool::ListGroups => to_text(&tools.list_groups().await?),
        Tool::ListTasks => to_text(&tools.list_tasks(parse(arguments)?).await?),
        Tool::GetSchedule => to_text(&tools.get_schedule(parse(arguments)?).await?),
        Tool::ListSubjects => to_text(&tools.list_subjects(parse(arguments)?).await?),
        Tool::ListAnnouncements => to_text(&tools.list_announcements(parse(arguments)?).await?),
        Tool::CreateTask => to_text(&tools.create_task(parse(arguments)?).await?),
        Tool::UpdateTask => to_text(&tools.update_task(parse(arguments)?).await?),
        Tool::SetTaskCompleted => to_text(&tools.set_task_completed(parse(arguments)?).await?),
    }
}

/// Absent arguments count as an empty object, as for a tool that takes none.
fn parse<T: DeserializeOwned>(arguments: Option<&RawValue>) -> Result<T, ToolFailure> {
    serde_json::from_str(arguments.map_or("{}", RawValue::get))
        .map_err(|e| ToolFailure::Arguments(e.to_string()))
}

fn to_text<T: Serialize>(value: &T) -> Result<String, ToolFailure> {
    serde_json::to_string(value)
        .map_err(|e| AppError::internal(format!("Tool result not serializable: {e}")).into())
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct NoArgs {}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupArgs {
    pub group_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListTasksArgs {
    pub group_id: Uuid,
    /// The archive of past and completed tasks instead of the current ones.
    #[serde(default)]
    pub archived: bool,
    /// Every kind when left out.
    #[schema(inline)]
    pub r#type: Option<ItemType>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskArgs {
    pub group_id: Uuid,
    #[schema(inline)]
    pub r#type: ItemType,
    /// At most 60 characters.
    pub title: String,
    pub subject_id: Uuid,
    /// One of the subject's courses, when the task is for that course only.
    pub course_id: Option<Uuid>,
    /// At most 1000 characters.
    pub description: Option<String>,
    /// The day the task is due, `YYYY-MM-DD`.
    pub due_date: NaiveDate,
    #[serde(default)]
    pub allow_duplicate: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub title: Option<String>,
    pub description: Option<String>,
    /// `YYYY-MM-DD`
    pub due_date: Option<NaiveDate>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetTaskCompletedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub completed: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentGroup {
    id: Uuid,
    name: String,
    role: Role,
    time_zone: String,
    /// The user may read the group but change nothing in it.
    read_only: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentTask {
    id: Uuid,
    r#type: ItemType,
    title: String,
    subject: String,
    course: Option<String>,
    description: String,
    due_date: NaiveDate,
    completed: bool,
    /// A moderator's addition to the task.
    remark: String,
    created_by: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentSchedule {
    first_period_starts: String,
    period_minutes: i32,
    periods_per_day: i32,
    /// Minutes of break after a period, by period.
    breaks: std::collections::BTreeMap<i32, i32>,
    lessons: Vec<AgentLesson>,
    changes: Vec<AgentScheduleChange>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentLesson {
    id: Uuid,
    /// 1 for Monday to 5 for Friday.
    weekday: i32,
    period: i32,
    /// How many periods it lasts.
    periods: i32,
    subject: Option<String>,
    course: Option<String>,
    room: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentScheduleChange {
    week_starting: NaiveDate,
    lesson_id: Uuid,
    cancelled: bool,
    weekday: Option<i32>,
    period: Option<i32>,
    subject: Option<String>,
    room: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentSubject {
    id: Uuid,
    name: String,
    courses: Vec<AgentCourse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentCourse {
    id: Uuid,
    name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentAnnouncement {
    id: Uuid,
    content: String,
    important: bool,
    created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Done {
    task_id: Uuid,
}

struct Tools<'a> {
    state: &'a AppState,
    caller: &'a AgentCaller,
}

impl Tools<'_> {
    async fn group(&self, group_id: Uuid) -> AppResult<TenantContext> {
        TenantContext::resolve_with(
            &self.state.db,
            self.caller.user.clone(),
            group_id,
            Reach::MemberOnly,
        )
        .await
    }

    async fn list_groups(&self) -> AppResult<Vec<AgentGroup>> {
        let status = GroupService::from_state(self.state)
            .get_status(Some(self.caller.user.user_id))
            .await?;
        Ok(status
            .groups
            .into_iter()
            .filter(|group| !group.banned)
            .map(|group| AgentGroup {
                id: group.id,
                name: group.name,
                role: group.role,
                time_zone: group.time_zone,
                read_only: group.muted,
            })
            .collect())
    }

    async fn list_tasks(&self, args: ListTasksArgs) -> AppResult<Vec<AgentTask>> {
        let group = self.group(args.group_id).await?;
        let user_id = self.caller.user.user_id;
        let items = ItemsService::from_state(self.state);
        let users = UserService::from_state(self.state);
        let (list, checks) = tokio::try_join!(
            items.get_items(
                group.tenant_id,
                user_id,
                GetItemsFilter {
                    item_type: args.r#type,
                    archived: args.archived,
                    subject_id: None,
                    hide_checked: false,
                    personalized: true,
                },
                false,
            ),
            users.get_checks(user_id),
        )?;
        let completed: HashSet<Uuid> = checks.item_ids.into_iter().collect();
        let due_dates = local_dates(
            self.state,
            group.tenant_id,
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
            .map(|(item, due_date)| AgentTask {
                completed: completed.contains(&item.id),
                id: item.id,
                r#type: item.r#type,
                title: item.title,
                subject: subject_label(&item.subject_name),
                course: item.course_name,
                description: item.description,
                due_date,
                remark: item.editor_note,
                created_by: item.created_by_name,
            })
            .collect())
    }

    async fn get_schedule(&self, args: GroupArgs) -> AppResult<AgentSchedule> {
        let group = self.group(args.group_id).await?;
        let groups = GroupService::from_state(self.state);
        let schedules = ScheduleService::from_state(self.state);
        let this_monday = monday_of(Utc::now().date_naive());
        let weeks = ScheduleSubsQuery {
            from: WeekStart::try_from(this_monday).ok(),
            to: this_monday
                .checked_add_days(Days::new(7 * (SCHEDULE_CHANGE_WEEKS - 1)))
                .and_then(|monday| WeekStart::try_from(monday).ok()),
        };
        let (summary, schedule, subs) = tokio::try_join!(
            groups.get_group(&group),
            schedules.get_schedule(group.tenant_id, Some(self.caller.user.user_id)),
            schedules.get_subs(group.tenant_id, weeks),
        )?;

        let config = summary.schedule_config;
        Ok(AgentSchedule {
            first_period_starts: config.start_time,
            period_minutes: config.lesson_duration_mins,
            periods_per_day: config.total_slots,
            breaks: config.breaks,
            lessons: schedule
                .lessons
                .into_iter()
                .map(|lesson| AgentLesson {
                    id: lesson.id,
                    weekday: lesson.day,
                    period: lesson.slot,
                    periods: lesson.duration,
                    subject: lesson.subject_name.as_deref().map(subject_label),
                    course: lesson.course_name,
                    room: lesson.room,
                })
                .collect(),
            changes: subs
                .into_iter()
                .map(|sub| AgentScheduleChange {
                    week_starting: sub.week_start,
                    lesson_id: sub.lesson_id,
                    cancelled: sub.cancelled,
                    weekday: sub.day,
                    period: sub.slot,
                    subject: sub.subject.as_deref().map(subject_label),
                    room: sub.room,
                })
                .collect(),
        })
    }

    async fn list_subjects(&self, args: GroupArgs) -> AppResult<Vec<AgentSubject>> {
        let group = self.group(args.group_id).await?;
        let subjects = ScheduleService::from_state(self.state)
            .get_subjects(group.tenant_id)
            .await?;
        Ok(subjects
            .into_iter()
            .map(|subject| AgentSubject {
                id: subject.id,
                name: subject_label(&subject.name),
                courses: subject
                    .courses
                    .into_iter()
                    .map(|course| AgentCourse {
                        id: course.id,
                        name: course.name,
                    })
                    .collect(),
            })
            .collect())
    }

    async fn list_announcements(&self, args: GroupArgs) -> AppResult<Vec<AgentAnnouncement>> {
        let group = self.group(args.group_id).await?;
        let announcements = AnnouncementService::from_state(self.state)
            .list(group.tenant_id, self.caller.user.user_id)
            .await?;
        Ok(announcements
            .into_iter()
            .map(|announcement| AgentAnnouncement {
                id: announcement.id,
                content: announcement.content,
                important: announcement.important,
                created_at: announcement.created_at,
            })
            .collect())
    }

    async fn create_task(&self, args: CreateTaskArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        group.require(Permission::CreateItems)?;
        let dto = CreateItemDto {
            r#type: args.r#type,
            title: args.title,
            subject: ItemSubjectDto::Group {
                subject_id: args.subject_id,
                course_id: args.course_id,
            },
            description: args.description,
            attachment_ids: Vec::new(),
            due_date: end_of_day(self.state, group.tenant_id, args.due_date).await?,
            confirm_duplicate: args.allow_duplicate,
        };
        validated(&dto)?;

        let task_id = ItemsService::from_state(self.state)
            .create_item(group.tenant_id, ContentActor::from_context(&group)?, &dto)
            .await?;
        Ok(Done { task_id })
    }

    async fn update_task(&self, args: UpdateTaskArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let due_date = match args.due_date {
            Some(day) => Some(end_of_day(self.state, group.tenant_id, day).await?),
            None => None,
        };
        let dto = UpdateItemDto {
            title: args.title,
            subject: None,
            description: args.description,
            due_date,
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
        Ok(Done {
            task_id: args.task_id,
        })
    }

    async fn set_task_completed(&self, args: SetTaskCompletedArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let users = UserService::from_state(self.state);
        let user_id = self.caller.user.user_id;
        if args.completed {
            users
                .check_item(group.tenant_id, args.task_id, user_id)
                .await?;
        } else {
            users
                .uncheck_item(group.tenant_id, args.task_id, user_id)
                .await?;
        }
        Ok(Done {
            task_id: args.task_id,
        })
    }
}

fn validated<T: Validate>(dto: &T) -> AppResult<()> {
    dto.validate().map_err(|e| {
        AppError::Validation(e.field_errors().keys().map(ToString::to_string).collect())
    })
}

/// The day's last minute in the group's time zone, as the app sets a task's
/// date.
async fn end_of_day(state: &AppState, group_id: Uuid, day: NaiveDate) -> AppResult<DateTime<Utc>> {
    sqlx::query_scalar!(
        r#"SELECT (($1::date + time '23:59') AT TIME ZONE g.time_zone) AS "due!"
           FROM groups g WHERE g.id = $2"#,
        day,
        group_id
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::not_found("Group not found."))
}

/// The days the moments fall on in the group's time zone, in their order.
async fn local_dates(
    state: &AppState,
    group_id: Uuid,
    moments: &[DateTime<Utc>],
) -> AppResult<Vec<NaiveDate>> {
    if moments.is_empty() {
        return Ok(Vec::new());
    }
    Ok(sqlx::query_scalar!(
        r#"SELECT (m.at AT TIME ZONE g.time_zone)::date AS "day!"
           FROM groups g, unnest($2::timestamptz[]) WITH ORDINALITY AS m(at, position)
           WHERE g.id = $1
           ORDER BY m.position"#,
        group_id,
        moments
    )
    .fetch_all(&state.db)
    .await?)
}

fn monday_of(day: NaiveDate) -> NaiveDate {
    day - Days::new(u64::from(day.weekday().num_days_from_monday()))
}

/// A subject the app names in the user's language is stored as its key;
/// the assistant gets the key's last part, which reads as the subject.
fn subject_label(name: &str) -> String {
    name.strip_prefix(SUBJECT_KEY_PREFIX)
        .map_or_else(|| name.to_owned(), |key| key.replace('_', " "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_tool_has_its_own_name() {
        let names: HashSet<&str> = Tool::ALL.iter().map(|tool| tool.name()).collect();
        assert_eq!(names.len(), Tool::ALL.len());
        for tool in Tool::ALL {
            assert_eq!(Tool::from_name(tool.name()), Some(tool));
        }
        assert_eq!(Tool::from_name("delete_task"), None);
    }

    #[test]
    fn only_the_changing_tools_need_consent_to_changes() {
        let changing: Vec<&str> = Tool::ALL
            .into_iter()
            .filter(|tool| tool.changes())
            .map(Tool::name)
            .collect();
        assert_eq!(
            changing,
            ["create_task", "update_task", "set_task_completed"]
        );
    }

    /// MCP clients read the schemas on their own, without the OpenAPI
    /// document their references would point into.
    #[test]
    fn input_schemas_are_self_contained_objects() {
        for tool in Tool::ALL {
            let schema = serde_json::to_value(tool.input_schema()).unwrap();
            assert_eq!(schema["type"], "object", "{}", tool.name());
            assert!(
                !schema.to_string().contains("$ref"),
                "{} refers to a schema elsewhere",
                tool.name()
            );
        }
    }

    #[test]
    fn arguments_are_read_from_json_and_absent_ones_count_as_none() {
        let raw = RawValue::from_string(
            r#"{"groupId":"00000000-0000-0000-0000-000000000001","type":"exam"}"#.to_owned(),
        )
        .unwrap();
        let args: ListTasksArgs = parse(Some(&raw)).unwrap();
        assert_eq!(args.r#type, Some(ItemType::Exam));
        assert!(!args.archived);

        assert!(parse::<NoArgs>(None).is_ok());
        assert!(matches!(
            parse::<GroupArgs>(None),
            Err(ToolFailure::Arguments(_))
        ));
    }

    #[test]
    fn subjects_read_as_words() {
        assert_eq!(subject_label("courses.subjects.math"), "math");
        assert_eq!(
            subject_label("courses.subjects.computer_science"),
            "computer science"
        );
        assert_eq!(subject_label("Robotics Club"), "Robotics Club");
    }

    #[test]
    fn a_week_starts_on_its_monday() {
        let sunday = NaiveDate::from_ymd_opt(2026, 11, 29).unwrap();
        let monday = NaiveDate::from_ymd_opt(2026, 11, 23).unwrap();
        assert_eq!(monday_of(sunday), monday);
        assert_eq!(monday_of(monday), monday);
    }
}
