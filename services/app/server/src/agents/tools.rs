//! The tools an AI assistant may call, and what each one does for the user.
//!
//! Each runs through the same services and permission checks as the app, in
//! the group's context as the member the user is. Reading needs no more than
//! a connection; every change needs the user's consent to changes and is
//! counted against the assistant's budget. Nothing deletes, and nothing
//! reaches the account or another member's state.

mod groups;
mod notes;
mod schedule;
mod tasks;

use super::{caller::AgentCaller, limits::RetryAfter, subject_names::SubjectNames};
use crate::{
    assets::dto::FileContentDto,
    common::{
        extractors::{Reach, TenantContext},
        locale::Locale,
    },
    error::{AppError, AppResult},
    items::attachments::AttachmentDto,
    state::AppState,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::value::RawValue;
use utoipa::{
    PartialSchema,
    openapi::{RefOr, schema::Schema},
};
use uuid::Uuid;
use validator::Validate;

/// What an assistant learns when it connects.
pub const INSTRUCTIONS: &str = "Olauda organizes a school class or study group: its tasks \
(assignments and exams, optionally of a type such as homework, Dalton, test or presentation), \
its class notes, its weekly schedule and its announcements. \
Start with list_groups to find the group the user means; every other tool takes its id. For \
what is on a day or week, get_day has lessons with their changes, holidays and the tasks due. \
Dates are days in the group's time zone. Subject names are in the user's language. You act as \
the user, with their permissions in each group.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tool {
    ListGroups,
    ListMembers,
    ListSubjects,
    ListMyCourses,
    ListTasks,
    GetTask,
    ListNotes,
    GetNote,
    GetSchedule,
    GetDay,
    ListHolidays,
    ListAnnouncements,
    CreateTask,
    UpdateTask,
    SetTaskCompleted,
    SetTaskPinned,
    SetTaskArchived,
    CreateNote,
    UpdateNote,
    MarkAnnouncementsRead,
    SetMyCourses,
}

impl Tool {
    pub const ALL: [Self; 21] = [
        Self::ListGroups,
        Self::ListMembers,
        Self::ListSubjects,
        Self::ListMyCourses,
        Self::ListTasks,
        Self::GetTask,
        Self::ListNotes,
        Self::GetNote,
        Self::GetSchedule,
        Self::GetDay,
        Self::ListHolidays,
        Self::ListAnnouncements,
        Self::CreateTask,
        Self::UpdateTask,
        Self::SetTaskCompleted,
        Self::SetTaskPinned,
        Self::SetTaskArchived,
        Self::CreateNote,
        Self::UpdateNote,
        Self::MarkAnnouncementsRead,
        Self::SetMyCourses,
    ];

    pub const fn name(self) -> &'static str {
        match self {
            Self::ListGroups => "list_groups",
            Self::ListMembers => "list_members",
            Self::ListSubjects => "list_subjects",
            Self::ListMyCourses => "list_my_courses",
            Self::ListTasks => "list_tasks",
            Self::GetTask => "get_task",
            Self::ListNotes => "list_notes",
            Self::GetNote => "get_note",
            Self::GetSchedule => "get_schedule",
            Self::GetDay => "get_day",
            Self::ListHolidays => "list_holidays",
            Self::ListAnnouncements => "list_announcements",
            Self::CreateTask => "create_task",
            Self::UpdateTask => "update_task",
            Self::SetTaskCompleted => "set_task_completed",
            Self::SetTaskPinned => "set_task_pinned",
            Self::SetTaskArchived => "set_task_archived",
            Self::CreateNote => "create_note",
            Self::UpdateNote => "update_note",
            Self::MarkAnnouncementsRead => "mark_announcements_read",
            Self::SetMyCourses => "set_my_courses",
        }
    }

    pub const fn title(self) -> &'static str {
        match self {
            Self::ListGroups => "List Groups",
            Self::ListMembers => "List Members",
            Self::ListSubjects => "List Subjects",
            Self::ListMyCourses => "List My Courses",
            Self::ListTasks => "List Tasks",
            Self::GetTask => "Get Task",
            Self::ListNotes => "List Notes",
            Self::GetNote => "Get Note",
            Self::GetSchedule => "Get Schedule",
            Self::GetDay => "Get Day",
            Self::ListHolidays => "List Holidays",
            Self::ListAnnouncements => "List Announcements",
            Self::CreateTask => "Create Task",
            Self::UpdateTask => "Update Task",
            Self::SetTaskCompleted => "Check Off Task",
            Self::SetTaskPinned => "Pin Task",
            Self::SetTaskArchived => "Archive Task",
            Self::CreateNote => "Create Note",
            Self::UpdateNote => "Update Note",
            Self::MarkAnnouncementsRead => "Mark Announcements Read",
            Self::SetMyCourses => "Choose My Courses",
        }
    }

    pub const fn description(self) -> &'static str {
        match self {
            Self::ListGroups => {
                "The groups the user is a member of, with their ids and the user's role in each."
            }
            Self::ListMembers => {
                "The group's members by their pseudonyms and roles. Email addresses are never shown."
            }
            Self::ListSubjects => {
                "The group's subjects and their courses, with the ids create_task, create_note and set_my_courses need."
            }
            Self::ListMyCourses => {
                "The courses the user takes in the group, one per subject at most, and whether they have chosen them yet."
            }
            Self::ListTasks => {
                "The group's current tasks (or its archive), ordered by date, with whether the user has completed, pinned or archived each. Leaves out tasks of courses the user doesn't take."
            }
            Self::GetTask => {
                "One task in full: its description, the moderators' remark, and its files with links."
            }
            Self::ListNotes => {
                "The group's class notes, the latest lesson first, with the start of each text. Can be narrowed to a subject, a course or a topic. Leaves out notes of courses the user doesn't take."
            }
            Self::GetNote => "One class note in full: its whole text and its files with links.",
            Self::GetSchedule => {
                "The group's weekly schedule: when periods start and end, which weekdays have school, each lesson by weekday (1 = Monday) and period, and the changes of the next weeks."
            }
            Self::GetDay => {
                "Everything on one day or several days in a row: the lessons with that week's changes applied (cancelled ones marked) and their times, holidays, and the tasks due."
            }
            Self::ListHolidays => {
                "The group's days off for a year: the public and school holidays where its school is, except those it has school on, and the days off it added itself."
            }
            Self::ListAnnouncements => {
                "The group's announcements, newest first, with whether the user has read each."
            }
            Self::CreateTask => {
                "Adds a task to the group for everyone in it, due on the given day. Use list_subjects for the subject. Optionally set a type that belongs to the category. Refused when a duplicate exists for the subject on that day (same type for assignments, any exam for exams), unless allowDuplicate is set. A written exam is also refused when another one on that day could fall on the same students, since a student writes at most one a day, unless allowExamConflict is set."
            }
            Self::UpdateTask => {
                "Changes the title, type, description or date of a task. Only the fields given change."
            }
            Self::SetTaskCompleted => {
                "Checks a task off for the user, or marks it open again. Only the user's own state changes."
            }
            Self::SetTaskPinned => {
                "Pins a task to the top of the user's list, or unpins it. Only the user's own list changes."
            }
            Self::SetTaskArchived => {
                "Moves a task into the user's archive, or back into their list. Only the user's own list changes."
            }
            Self::CreateNote => {
                "Adds a class note to the group for everyone in it, such as what was covered in a lesson. Use list_subjects for the subject and get_schedule for the lesson. The text is Markdown."
            }
            Self::UpdateNote => {
                "Changes the title, topic or text of a note. Only the fields given change; the text is replaced as a whole."
            }
            Self::MarkAnnouncementsRead => {
                "Marks announcements as read for the user. Without ids, every announcement of the group."
            }
            Self::SetMyCourses => {
                "Replaces which courses the user takes in the group: one course per subject, from list_subjects. Subjects left out are taken without a course choice."
            }
        }
    }

    /// Whether it changes anything, which needs the user's consent and
    /// counts against the assistant's budget for changes.
    pub const fn changes(self) -> bool {
        matches!(
            self,
            Self::CreateTask
                | Self::UpdateTask
                | Self::SetTaskCompleted
                | Self::SetTaskPinned
                | Self::SetTaskArchived
                | Self::CreateNote
                | Self::UpdateNote
                | Self::MarkAnnouncementsRead
                | Self::SetMyCourses
        )
    }

    /// Calling it again with the same arguments changes nothing more.
    pub const fn idempotent(self) -> bool {
        !matches!(self, Self::CreateTask | Self::CreateNote)
    }

    pub fn input_schema(self) -> RefOr<Schema> {
        match self {
            Self::ListGroups => groups::NoArgs::schema(),
            Self::ListMembers
            | Self::ListSubjects
            | Self::ListMyCourses
            | Self::GetSchedule
            | Self::ListAnnouncements => GroupArgs::schema(),
            Self::ListTasks => tasks::ListTasksArgs::schema(),
            Self::GetTask => tasks::TaskArgs::schema(),
            Self::ListNotes => notes::ListNotesArgs::schema(),
            Self::GetNote => notes::NoteArgs::schema(),
            Self::GetDay => schedule::GetDayArgs::schema(),
            Self::ListHolidays => schedule::ListHolidaysArgs::schema(),
            Self::CreateTask => tasks::CreateTaskArgs::schema(),
            Self::UpdateTask => tasks::UpdateTaskArgs::schema(),
            Self::SetTaskCompleted => tasks::SetTaskCompletedArgs::schema(),
            Self::SetTaskPinned => tasks::SetTaskPinnedArgs::schema(),
            Self::SetTaskArchived => tasks::SetTaskArchivedArgs::schema(),
            Self::CreateNote => notes::CreateNoteArgs::schema(),
            Self::UpdateNote => notes::UpdateNoteArgs::schema(),
            Self::MarkAnnouncementsRead => groups::MarkAnnouncementsReadArgs::schema(),
            Self::SetMyCourses => groups::SetMyCoursesArgs::schema(),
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
        Tool::ListMembers => to_text(&tools.list_members(parse(arguments)?).await?),
        Tool::ListSubjects => to_text(&tools.list_subjects(parse(arguments)?).await?),
        Tool::ListMyCourses => to_text(&tools.list_my_courses(parse(arguments)?).await?),
        Tool::ListTasks => to_text(&tools.list_tasks(parse(arguments)?).await?),
        Tool::GetTask => to_text(&tools.get_task(parse(arguments)?).await?),
        Tool::ListNotes => to_text(&tools.list_notes(parse(arguments)?).await?),
        Tool::GetNote => to_text(&tools.get_note(parse(arguments)?).await?),
        Tool::GetSchedule => to_text(&tools.get_schedule(parse(arguments)?).await?),
        Tool::GetDay => to_text(&tools.get_day(parse(arguments)?).await?),
        Tool::ListHolidays => to_text(&tools.list_holidays(parse(arguments)?).await?),
        Tool::ListAnnouncements => to_text(&tools.list_announcements(parse(arguments)?).await?),
        Tool::CreateTask => to_text(&tools.create_task(parse(arguments)?).await?),
        Tool::UpdateTask => to_text(&tools.update_task(parse(arguments)?).await?),
        Tool::SetTaskCompleted => to_text(&tools.set_task_completed(parse(arguments)?).await?),
        Tool::SetTaskPinned => to_text(&tools.set_task_pinned(parse(arguments)?).await?),
        Tool::SetTaskArchived => to_text(&tools.set_task_archived(parse(arguments)?).await?),
        Tool::CreateNote => to_text(&tools.create_note(parse(arguments)?).await?),
        Tool::UpdateNote => to_text(&tools.update_note(parse(arguments)?).await?),
        Tool::MarkAnnouncementsRead => {
            to_text(&tools.mark_announcements_read(parse(arguments)?).await?)
        }
        Tool::SetMyCourses => to_text(&tools.set_my_courses(parse(arguments)?).await?),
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

#[derive(Debug, serde::Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GroupArgs {
    pub group_id: Uuid,
}

/// What a change reports back: the id of what it created or changed.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Done {
    id: Uuid,
}

/// A file of a task or note, as a link the assistant can open.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentFile {
    name: Option<String>,
    /// `image`, `pdf` or `document`.
    kind: &'static str,
    url: String,
}

fn agent_files(attachments: Vec<AttachmentDto>) -> Vec<AgentFile> {
    attachments
        .into_iter()
        .map(|attachment| {
            let (kind, url) = match attachment.file.content {
                FileContentDto::Image(image) => ("image", image.url),
                FileContentDto::Pdf(pdf) => ("pdf", pdf.download_url),
                FileContentDto::Document(document) => ("document", document.download_url),
            };
            AgentFile {
                name: attachment.file.name,
                kind,
                url,
            }
        })
        .collect()
}

struct Tools<'a> {
    state: &'a AppState,
    caller: &'a AgentCaller,
}

impl Tools<'_> {
    fn user_id(&self) -> Uuid {
        self.caller.user.user_id
    }

    async fn group(&self, group_id: Uuid) -> AppResult<TenantContext> {
        TenantContext::resolve_with(
            &self.state.db,
            self.caller.user.clone(),
            group_id,
            Reach::MemberOnly,
        )
        .await
    }

    /// The language the user reads the app in.
    async fn locale(&self) -> AppResult<Locale> {
        let language = sqlx::query_scalar!(
            r#"SELECT preferences->>'language' AS language FROM users WHERE id = $1"#,
            self.user_id()
        )
        .fetch_optional(&self.state.db)
        .await?
        .flatten();
        Ok(Locale::from_stored(language.as_deref()))
    }

    async fn subject_names(&self) -> AppResult<SubjectNames> {
        Ok(SubjectNames::new(self.locale().await?))
    }

    /// The day's last minute in the group's time zone, as the app sets a
    /// task's date.
    async fn end_of_day(&self, group_id: Uuid, day: NaiveDate) -> AppResult<DateTime<Utc>> {
        sqlx::query_scalar!(
            r#"SELECT (($1::date + time '23:59') AT TIME ZONE g.time_zone) AS "due!"
               FROM groups g WHERE g.id = $2"#,
            day,
            group_id
        )
        .fetch_optional(&self.state.db)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found."))
    }

    /// The days the moments fall on in the group's time zone, in their order.
    async fn local_dates(
        &self,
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
        .fetch_all(&self.state.db)
        .await?)
    }

    /// Today in the group's time zone.
    async fn today(&self, group_id: Uuid) -> AppResult<NaiveDate> {
        Ok(self
            .local_dates(group_id, &[Utc::now()])
            .await?
            .pop()
            .unwrap_or_else(|| Utc::now().date_naive()))
    }
}

fn validated<T: Validate>(dto: &T) -> AppResult<()> {
    dto.validate().map_err(|e| {
        AppError::Validation(e.field_errors().keys().map(ToString::to_string).collect())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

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
    fn no_tool_deletes_or_reaches_the_account() {
        for tool in Tool::ALL {
            let name = tool.name();
            assert!(
                ![
                    "delete", "remove", "leave", "invite", "account", "ban", "mute"
                ]
                .iter()
                .any(|word| name.contains(word)),
                "{name}"
            );
        }
    }

    #[test]
    fn only_the_changing_tools_need_consent_to_changes() {
        let reading: Vec<&str> = Tool::ALL
            .into_iter()
            .filter(|tool| !tool.changes())
            .map(Tool::name)
            .collect();
        assert!(
            reading
                .iter()
                .all(|name| name.starts_with("list_") || name.starts_with("get_"))
        );
        assert!(
            Tool::ALL
                .into_iter()
                .filter(|tool| tool.changes())
                .all(|tool| !tool.name().starts_with("list_") && !tool.name().starts_with("get_"))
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
            r#"{"groupId":"00000000-0000-0000-0000-000000000001","category":"exam"}"#.to_owned(),
        )
        .unwrap();
        let args: tasks::ListTasksArgs = parse(Some(&raw)).unwrap();
        assert!(!args.archived);

        assert!(parse::<groups::NoArgs>(None).is_ok());
        assert!(matches!(
            parse::<GroupArgs>(None),
            Err(ToolFailure::Arguments(_))
        ));
    }
}
