use crate::{
    assets::dto::{FileDto, UploadDto},
    common::{group_type::CourseType, patch},
    items::{attachments::AttachmentDto, dto::ItemSubjectDto},
    reports::dto::ReportCategory,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// The occurrence of a weekly lesson a note was taken in.
#[derive(Debug, Clone, Copy, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteLessonDto {
    pub lesson_id: Uuid,
    /// The day it took place, which a schedule change can move within its
    /// week.
    pub date: NaiveDate,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteDto {
    #[validate(length(min = 1, max = 80))]
    pub title: String,
    pub subject: ItemSubjectDto,
    /// A unit or chapter of the course the note belongs to; blank for none.
    #[validate(length(max = 40))]
    pub topic: Option<String>,
    #[validate(length(max = 10000))]
    pub content: Option<String>,
    pub lesson: Option<NoteLessonDto>,
    /// Uploads of the creator to attach, in display order.
    #[serde(default)]
    pub attachment_ids: Vec<Uuid>,
}

/// Fields left out keep their value.
#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNoteDto {
    #[validate(length(min = 1, max = 80))]
    pub title: Option<String>,
    pub subject: Option<ItemSubjectDto>,
    /// Blank removes the topic.
    #[validate(length(max = 40))]
    pub topic: Option<String>,
    #[validate(length(max = 10000))]
    pub content: Option<String>,
    /// `null` unlinks the note from its lesson.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<NoteLessonDto>)]
    pub lesson: Option<Option<NoteLessonDto>>,
}

/// Files of a note not created yet, to fill in its form from.
#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DraftNoteDto {
    /// Uploads of the member not attached to anything yet, in display order.
    #[validate(length(min = 1, max = 12))]
    pub attachment_ids: Vec<Uuid>,
}

/// How a new note is filed, read from its files. The member checks it and
/// adds any text of their own before the note is created.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteDraftDto {
    pub title: String,
    /// `None` when the files match none of the group's subjects.
    pub subject_id: Option<Uuid>,
    pub topic: Option<String>,
    /// The pictures that were turned upright, which replace the uploads of
    /// the same ID.
    pub turned_files: Vec<UploadDto>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AddNoteAttachmentDto {
    pub asset_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReportNoteDto {
    pub note_id: Uuid,
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct NotesQuery {
    /// Leaves out notes of courses the member does not take.
    #[serde(default)]
    pub personalized: bool,
}

/// A note as lists show it: everything but its full text and files.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteSummaryDto {
    pub id: Uuid,
    pub title: String,
    pub topic: Option<String>,
    /// `None` when the subject was typed in by hand instead of picked.
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub course_name: Option<String>,
    /// The course's level in an Abitur group, whose courses of one level
    /// share their notes.
    pub course_type: Option<CourseType>,
    /// Whether the member takes the note's course, or in an Abitur group a
    /// course of the same level.
    pub takes_course: bool,
    /// The start of the text.
    pub excerpt: String,
    pub attachment_count: u32,
    /// The first file, which lists show as the note's picture.
    pub cover: Option<FileDto>,
    pub lesson_id: Option<Uuid>,
    pub lesson_date: Option<NaiveDate>,
    /// `None` once the creator deleted their account.
    pub created_by: Option<Uuid>,
    /// The creator's pseudonym, the same in every group.
    pub created_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteListDto {
    /// The latest lesson first.
    pub notes: Vec<NoteSummaryDto>,
    /// How many notes a personalized list left out because they belong to
    /// courses the member does not take.
    pub hidden_by_courses: usize,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteDto {
    pub id: Uuid,
    pub title: String,
    pub topic: Option<String>,
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    pub subject_name: String,
    pub course_name: Option<String>,
    pub course_type: Option<CourseType>,
    pub takes_course: bool,
    pub content: String,
    pub attachments: Vec<AttachmentDto>,
    pub lesson_id: Option<Uuid>,
    pub lesson_date: Option<NaiveDate>,
    pub created_by: Option<Uuid>,
    pub created_by_name: Option<String>,
    /// Only for superadmins, who need it to follow up on reports.
    pub created_by_email: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}
