//! The user's groups: who is in them, their subjects and the user's courses,
//! and their announcements.

use super::{Done, GroupArgs, Tools};
use crate::{
    announcements::{dto::AnnouncementDto, service::AnnouncementService},
    common::role::{MemberRole, Role},
    error::{AppError, AppResult},
    group::{dto::GroupSummaryDto, member_policy::Caller, service::GroupService},
    schedule::service::ScheduleService,
    user::service::UserService,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use utoipa::ToSchema;
use uuid::Uuid;

/// At most this many announcements are marked read in one call, as in the
/// app.
const MAX_ANNOUNCEMENTS_MARKED: usize = 500;

#[derive(Debug, Deserialize, ToSchema)]
pub struct NoArgs {}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MarkAnnouncementsReadArgs {
    pub group_id: Uuid,
    /// Every announcement of the group when left out.
    pub announcement_ids: Option<Vec<Uuid>>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetMyCoursesArgs {
    pub group_id: Uuid,
    /// One course per subject; replaces the whole selection in this group.
    #[schema(inline)]
    pub courses: Vec<CourseChoice>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CourseChoice {
    pub subject_id: Uuid,
    pub course_id: Uuid,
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
struct AgentMember {
    /// The member's name, which they choose themselves or got at random; the
    /// same in every group.
    name: String,
    role: MemberRole,
    joined_at: DateTime<Utc>,
    is_you: bool,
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
struct AgentMyCourses {
    /// Whether the user has chosen their courses in this group yet.
    chosen: bool,
    courses: Vec<AgentMyCourse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentMyCourse {
    subject_id: Uuid,
    subject: String,
    course_id: Uuid,
    course: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct AgentAnnouncement {
    id: Uuid,
    content: String,
    important: bool,
    pub(super) read: bool,
    created_at: DateTime<Utc>,
}

impl From<AnnouncementDto> for AgentAnnouncement {
    fn from(announcement: AnnouncementDto) -> Self {
        Self {
            id: announcement.id,
            content: announcement.content,
            important: announcement.important,
            read: announcement.read,
            created_at: announcement.created_at,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Marked {
    marked_read: usize,
}

impl Tools<'_> {
    /// The groups the user is a member of and can open.
    pub(super) async fn open_groups(&self) -> AppResult<Vec<GroupSummaryDto>> {
        let mut groups = GroupService::from_state(self.state)
            .get_status(Some(self.user_id()))
            .await?
            .groups;
        groups.retain(|group| !group.banned);
        Ok(groups)
    }

    pub(super) async fn list_groups(&self) -> AppResult<impl Serialize> {
        Ok(self
            .open_groups()
            .await?
            .into_iter()
            .map(|group| AgentGroup {
                id: group.id,
                name: group.name,
                role: group.role,
                time_zone: group.time_zone,
                read_only: group.muted,
            })
            .collect::<Vec<_>>())
    }

    pub(super) async fn list_members(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let members = GroupService::from_state(self.state)
            .list_members(
                group.tenant_id,
                group.group_owner_id,
                Caller::from_tenant(&group),
            )
            .await?;
        Ok(members
            .into_iter()
            .map(|member| AgentMember {
                is_you: member.user_id == self.user_id(),
                name: member.name,
                role: member.role,
                joined_at: member.joined_at,
            })
            .collect::<Vec<_>>())
    }

    pub(super) async fn list_subjects(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let schedules = ScheduleService::from_state(self.state);
        let (subjects, names) = tokio::try_join!(
            schedules.get_subjects(group.tenant_id),
            self.subject_names(),
        )?;
        Ok(subjects
            .into_iter()
            .map(|subject| AgentSubject {
                id: subject.id,
                name: names.subject(&subject.name),
                courses: subject
                    .courses
                    .into_iter()
                    .map(|course| AgentCourse {
                        id: course.id,
                        name: names.course(&course.name),
                    })
                    .collect(),
            })
            .collect::<Vec<_>>())
    }

    pub(super) async fn list_my_courses(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let (rows, chosen, names) = tokio::try_join!(
            async {
                Ok::<_, AppError>(
                    sqlx::query!(
                        r#"SELECT s.id AS subject_id, s.name AS subject_name,
                                  c.id AS course_id, c.name AS course_name
                           FROM user_courses uc
                           JOIN courses c ON c.id = uc.course_id
                           JOIN subjects s ON s.id = c.subject_id
                           WHERE uc.user_id = $1 AND s.tenant_id = $2
                           ORDER BY s.name"#,
                        self.user_id(),
                        group.tenant_id
                    )
                    .fetch_all(&self.state.db)
                    .await?,
                )
            },
            async {
                Ok::<_, AppError>(
                    sqlx::query_scalar!(
                        r#"SELECT done_course_setup FROM user_roles
                           WHERE user_id = $1 AND tenant_id = $2"#,
                        self.user_id(),
                        group.tenant_id
                    )
                    .fetch_optional(&self.state.db)
                    .await?
                    .unwrap_or(false),
                )
            },
            self.subject_names(),
        )?;

        Ok(AgentMyCourses {
            chosen,
            courses: rows
                .into_iter()
                .map(|row| AgentMyCourse {
                    subject_id: row.subject_id,
                    subject: names.subject(&row.subject_name),
                    course_id: row.course_id,
                    course: names.course(&row.course_name),
                })
                .collect(),
        })
    }

    pub(super) async fn list_announcements(&self, args: GroupArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        self.announcements_of(group.tenant_id).await
    }

    pub(super) async fn announcements_of(
        &self,
        group_id: Uuid,
    ) -> AppResult<Vec<AgentAnnouncement>> {
        Ok(AnnouncementService::from_state(self.state)
            .list(group_id, self.user_id())
            .await?
            .into_iter()
            .map(AgentAnnouncement::from)
            .collect())
    }

    pub(super) async fn mark_announcements_read(
        &self,
        args: MarkAnnouncementsReadArgs,
    ) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let announcements = AnnouncementService::from_state(self.state);
        let ids: Vec<Uuid> = match args.announcement_ids {
            Some(ids) => ids
                .into_iter()
                .collect::<HashSet<_>>()
                .into_iter()
                .collect(),
            None => announcements
                .list(group.tenant_id, self.user_id())
                .await?
                .into_iter()
                .filter(|announcement| !announcement.read)
                .map(|announcement| announcement.id)
                .collect(),
        };
        if ids.len() > MAX_ANNOUNCEMENTS_MARKED {
            return Err(AppError::bad_request(
                "Mark at most 500 announcements at once.",
            ));
        }
        if !ids.is_empty() {
            announcements
                .mark_read(group.tenant_id, self.user_id(), &ids)
                .await?;
        }
        Ok(Marked {
            marked_read: ids.len(),
        })
    }

    pub(super) async fn set_my_courses(&self, args: SetMyCoursesArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let courses = args
            .courses
            .into_iter()
            .map(|choice| (choice.subject_id, choice.course_id))
            .collect();
        UserService::from_state(self.state)
            .update_setup(self.user_id(), group.tenant_id, courses)
            .await?;
        Ok(Done {
            id: group.tenant_id,
        })
    }
}
