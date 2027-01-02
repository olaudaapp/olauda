use super::{
    attachments::AttachmentDto,
    category::{ItemCategory, ItemType},
    timing::{DueTimeDto, IndividualDatesDto},
};
use crate::{common::patch, error::ErrorCode};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// What a task or note is about: a subject of the group, optionally narrowed
/// to one of its courses, or a subject typed in by hand that the group does
/// not offer.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum ItemSubjectDto {
    #[serde(rename_all = "camelCase")]
    Group {
        subject_id: Uuid,
        course_id: Option<Uuid>,
    },
    #[serde(rename_all = "camelCase")]
    Custom { custom_name: String },
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateItemDto {
    pub category: ItemCategory,
    pub r#type: Option<ItemType>,
    #[validate(length(min = 1, max = 60))]
    pub title: String,
    pub subject: ItemSubjectDto,
    #[validate(length(max = 1000))]
    pub description: Option<String>,
    /// Uploads of the creator to attach, in display order.
    #[serde(default)]
    pub attachment_ids: Vec<Uuid>,
    pub due_date: DateTime<Utc>,
    #[serde(default)]
    pub due_time: Option<DueTimeDto>,
    #[serde(default)]
    pub individual_dates: Option<IndividualDatesDto>,
    #[serde(default)]
    pub length_mins: Option<i16>,
    /// Only the creator sees the task. It can't bother anyone then, so neither
    /// a duplicate nor another exam stands in its way.
    #[serde(default)]
    pub private: bool,
    /// Creates the task even though one for the same subject and day exists.
    #[serde(default)]
    pub confirm_duplicate: bool,
    /// Creates the written exam even though the same students could then have
    /// more of them on the day than the group allows.
    #[serde(default)]
    pub confirm_exam_conflict: bool,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateItemDto {
    #[validate(length(min = 1, max = 60))]
    pub title: Option<String>,
    /// `null` clears the type.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<ItemType>)]
    pub r#type: Option<Option<ItemType>>,
    pub subject: Option<ItemSubjectDto>,
    #[validate(length(max = 1000))]
    pub description: Option<String>,
    pub due_date: Option<DateTime<Utc>>,
    /// `null` clears the due time.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<DueTimeDto>)]
    pub due_time: Option<Option<DueTimeDto>>,
    /// `null` clears individual dates.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<IndividualDatesDto>)]
    pub individual_dates: Option<Option<IndividualDatesDto>>,
    /// `null` clears the exam duration.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<i16>)]
    pub length_mins: Option<Option<i16>>,
    /// `false` shares a private task with the group, `true` takes it back, which
    /// only its creator can, and only while nobody else has added to it.
    pub private: Option<bool>,
    /// Shares the task even though one for the same subject and day exists.
    #[serde(default)]
    pub confirm_duplicate: bool,
    /// Shares the written exam even though the same students could then have
    /// more of them on the day than the group allows.
    #[serde(default)]
    pub confirm_exam_conflict: bool,
    /// The revision that was edited. The save is refused once the task has a
    /// newer one; without it, it replaces whatever is there.
    pub revision: Option<i32>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AddAttachmentDto {
    pub asset_id: Uuid,
}

pub const NOTE_MAX_CHARS: usize = 2000;

/// An empty note removes the current one.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateEditorNoteDto {
    pub editor_note: String,
    /// The note that was edited. The save is refused once the task has another
    /// one; without it, it replaces whatever is there.
    pub replaces: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct ItemsQuery {
    /// Every category when left out.
    pub category: Option<ItemCategory>,
    /// Every type when left out.
    pub r#type: Option<ItemType>,
    /// The archive instead of the current tasks.
    #[serde(default)]
    pub archived: bool,
    pub subject_id: Option<Uuid>,
    #[serde(default)]
    pub hide_checked: bool,
    /// Leaves out tasks of courses the member does not take.
    #[serde(default)]
    pub personalized: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ItemEditorDto {
    /// `None` once the editor deleted their account.
    pub id: Option<Uuid>,
    /// The editor's name, the same in every group.
    pub name: Option<String>,
    /// Only for superadmins, who need it to follow up on reports.
    pub email: Option<String>,
    pub edited_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ItemDto {
    pub id: Uuid,
    pub category: ItemCategory,
    pub r#type: Option<ItemType>,
    pub title: String,
    /// `None` when the subject was typed in by hand instead of picked.
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub course_name: Option<String>,
    /// Whether the member takes the task's course.
    pub takes_course: bool,
    pub description: String,
    pub attachments: Vec<AttachmentDto>,
    pub due_date: DateTime<Utc>,
    pub due_time: Option<DueTimeDto>,
    pub individual_dates: Option<IndividualDatesDto>,
    pub length_mins: Option<i16>,
    /// `None` once the creator deleted their account.
    pub created_by: Option<Uuid>,
    /// The creator's name, the same in every group.
    pub created_by_name: Option<String>,
    /// Only for superadmins, who need it to follow up on reports.
    pub created_by_email: Option<String>,
    /// Every member who has edited the task, latest edit first.
    pub editors: Vec<ItemEditorDto>,
    pub editor_note: String,
    /// True when this assignment has enough information for an automated
    /// solution to be generated and none has been saved yet at the member's
    /// chosen length. Always false for exams.
    pub can_generate_solution: bool,
    /// Shared AI-generated solution for this assignment at the member's chosen
    /// length, once generated.
    pub solution: Option<String>,
    /// Nobody but the member asking sees it.
    pub private: bool,
    /// Goes up with every edit, for `UpdateItemDto::revision`.
    pub revision: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl ItemDto {
    /// What the task is about, as a request names it.
    pub fn subject(&self) -> ItemSubjectDto {
        match self.subject_id {
            Some(subject_id) => ItemSubjectDto::Group {
                subject_id,
                course_id: self.course_id,
            },
            None => ItemSubjectDto::Custom {
                custom_name: self.subject_name.clone(),
            },
        }
    }
}

/// One NDJSON line emitted while streaming or returning an assignment's shared
/// solution.
#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum SolutionStreamEvent {
    Delta {
        text: String,
    },
    Done {
        solution: String,
    },
    Error {
        #[serde(skip_serializing_if = "Option::is_none")]
        code: Option<ErrorCode>,
        message: String,
    },
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ItemListDto {
    pub items: Vec<ItemDto>,
    /// How many tasks a personalized list left out because they belong to
    /// courses the member does not take.
    pub hidden_by_courses: usize,
    /// Whether the group currently has any tasks at all, regardless of active
    /// filters, archive state, or course selection.
    pub has_any_items: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ItemCompletionsDto {
    /// How many other members completed each task, by its id, where any did.
    /// The caller is left out, so that their own check counts the moment they
    /// set it. `None` in a group so small that a number would give away who
    /// it was.
    pub by_others: Option<HashMap<Uuid, i64>>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EditorNoteDto {
    pub editor_note: String,
}
