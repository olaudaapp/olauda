use crate::{
    common::link_token::LinkToken,
    items::category::{ItemCategory, ItemType},
    reports::dto::ReportCategory,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateShareDto {
    /// 12 letters and digits the app made up for the link.
    #[schema(value_type = String)]
    pub token: LinkToken,
}

/// The tasks and notes whose links the member may end: what they shared
/// themselves, and everything shared if they wrote it or moderate the group.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShareListDto {
    pub task_ids: Vec<Uuid>,
    pub note_ids: Vec<Uuid>,
}

/// What a share link shows.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShareDto {
    pub group_name: String,
    pub avatar_url: Option<String>,
    pub content: SharedContentDto,
}

/// A task or note as people outside the group see it. It names nobody who
/// worked on it, says how many files there are without giving them out, and
/// leaves out the course, which groups often name after its teacher.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SharedContentDto {
    Task(SharedTaskDto),
    Note(SharedNoteDto),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SharedTaskDto {
    pub category: ItemCategory,
    pub r#type: Option<ItemType>,
    pub title: String,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub description: String,
    pub editor_note: String,
    pub due_date: DateTime<Utc>,
    /// IANA name of the group's time zone, which decides the day it is due.
    pub time_zone: String,
    pub file_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SharedNoteDto {
    pub title: String,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub content: String,
    pub file_count: i64,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportShareDto {
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
    /// Where someone without an account can be reached about the report.
    /// Ignored for anyone signed in.
    #[validate(email, length(max = 254))]
    pub email: Option<String>,
}
