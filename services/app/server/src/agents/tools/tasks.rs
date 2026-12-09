//! The group's tasks, and the user's own marks on them: completed, pinned,
//! archived.

use super::{AgentFile, Done, Tools, agent_files, validated};
use crate::{
    agents::subject_names::SubjectNames,
    common::{content_actor::ContentActor, patch, permission::Permission},
    error::AppResult,
    items::{
        category::{ItemCategory, ItemType},
        dto::{CreateItemDto, ItemDto, ItemSubjectDto, UpdateItemDto},
        service::{GetItemsFilter, ItemsService},
    },
    user::{dto::VisibilityStatus, service::UserService},
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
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
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TaskArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskArgs {
    pub group_id: Uuid,
    #[schema(inline)]
    pub category: ItemCategory,
    /// Optional, and one that belongs to `category`.
    #[schema(inline)]
    pub r#type: Option<ItemType>,
    /// At most 60 characters.
    pub title: String,
    pub subject_id: Uuid,
    /// One of the subject's courses, when the task is for that course only.
    pub course_id: Option<Uuid>,
    /// At most 1000 characters.
    pub description: Option<String>,
    /// The day the task is due (or the exam date), `YYYY-MM-DD`.
    pub due_date: NaiveDate,
    #[serde(default)]
    pub allow_duplicate: bool,
    #[serde(default)]
    pub allow_exam_conflict: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub title: Option<String>,
    /// `null` clears the type.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(inline, value_type = Option<ItemType>)]
    pub r#type: Option<Option<ItemType>>,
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

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetTaskPinnedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    pub pinned: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetTaskArchivedArgs {
    pub group_id: Uuid,
    pub task_id: Uuid,
    /// `false` brings it back into the list, even when it would drop into the
    /// archive on its own.
    pub archived: bool,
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
    pub completed: bool,
    pub pinned: bool,
    /// The user moved it into their archive themselves.
    pub archived_by_user: bool,
    /// A moderator's addition to the task.
    pub remark: String,
    pub created_by: Option<String>,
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
        archived: bool,
        category: Option<ItemCategory>,
        r#type: Option<ItemType>,
    ) -> AppResult<Vec<AgentTask>> {
        let items = ItemsService::from_state(self.state);
        let (list, marks, names) = tokio::try_join!(
            items.get_items(
                group_id,
                self.user_id(),
                GetItemsFilter {
                    category,
                    r#type,
                    archived,
                    subject_id: None,
                    hide_checked: false,
                    personalized: true,
                },
                false,
            ),
            self.task_marks(),
            self.subject_names(),
        )?;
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
            .collect())
    }

    pub(super) async fn list_tasks(&self, args: ListTasksArgs) -> AppResult<Vec<AgentTask>> {
        let group = self.group(args.group_id).await?;
        self.tasks_of(group.tenant_id, args.archived, args.category, args.r#type)
            .await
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
            due_time: None,
            individual_dates: None,
            length_mins: None,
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
        let due_date = match args.due_date {
            Some(day) => Some(self.end_of_day(group.tenant_id, day).await?),
            None => None,
        };
        let dto = UpdateItemDto {
            title: args.title,
            r#type: args.r#type,
            subject: None,
            description: args.description,
            due_date,
            due_time: None,
            individual_dates: None,
            length_mins: None,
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
