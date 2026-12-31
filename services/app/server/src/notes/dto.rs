use crate::{
    assets::dto::FileDto,
    common::{group_type::CourseType, patch},
    items::{attachments::AttachmentDto, dto::ItemSubjectDto},
    reports::dto::ReportCategory,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// The occurrence of a weekly lesson a note is about, past or still ahead.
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
    #[validate(length(max = 10000))]
    pub content: Option<String>,
    /// `null` unlinks the note from its lesson.
    #[serde(default, deserialize_with = "patch::nullable")]
    #[schema(value_type = Option<NoteLessonDto>)]
    pub lesson: Option<Option<NoteLessonDto>>,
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
    /// Reports only this file of the note.
    #[serde(default)]
    pub attachment_id: Option<Uuid>,
    #[serde(default)]
    pub category: Option<ReportCategory>,
    pub reason: Option<String>,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct NotesQuery {
    /// Leaves out notes of courses the member does not take. In an Abitur group,
    /// those of the other courses of a level they take stay in.
    #[serde(default)]
    pub personalized: bool,
    /// Gives every excerpt the note's whole text, for searching it.
    #[serde(default)]
    pub full_text: bool,
}

/// A note as lists show it: everything but its full text and files.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteSummaryDto {
    pub id: Uuid,
    pub title: String,
    /// `None` when the subject was typed in by hand instead of picked.
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub course_name: Option<String>,
    /// The course's level in an Abitur group.
    pub course_type: Option<CourseType>,
    /// Whether the member takes the note's course, or any course of its
    /// subject when it names none.
    pub takes_course: bool,
    /// The start of the text, or all of it where the list was asked for it.
    pub excerpt: String,
    pub attachment_count: u32,
    /// The first file, which lists show as the note's picture.
    pub cover: Option<FileDto>,
    pub lesson_id: Option<Uuid>,
    pub lesson_date: Option<NaiveDate>,
    /// `None` once the creator deleted their account.
    pub created_by: Option<Uuid>,
    /// The creator's name, the same in every group.
    pub created_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteListDto {
    /// The latest lesson first.
    pub notes: Vec<NoteSummaryDto>,
    /// How many notes a personalized list left out because of the courses the
    /// member takes.
    pub hidden_by_courses: usize,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NoteDto {
    pub id: Uuid,
    pub title: String,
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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Notes had topics once, and apps installed back then still send one.
    #[test]
    fn a_topic_from_an_older_app_is_ignored() {
        let created = json!({
            "title": "Linear functions",
            "subject": { "customName": "Maths" },
            "topic": "Analysis",
            "content": "y = mx + b",
        });
        assert!(serde_json::from_value::<CreateNoteDto>(created).is_ok());

        let edited = json!({ "title": "Linear functions", "topic": "" });
        assert!(serde_json::from_value::<UpdateNoteDto>(edited).is_ok());
    }
}
