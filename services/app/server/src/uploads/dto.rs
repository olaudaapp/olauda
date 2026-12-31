use crate::{
    assets::dto::UploadDto,
    items::{
        category::{AttachmentQuota, ItemCategory, ItemType},
        timing::{DueTimeDto, IndividualDatesDto},
    },
};
use chrono::NaiveDate;
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

/// What the server accepts, so clients can refuse a selection before
/// sending it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UploadLimitsDto {
    pub max_file_bytes: u64,
    /// The longest side the server stores an image at.
    pub max_image_dimension: u32,
    pub attachments_per_task: Vec<TaskAttachmentQuotaDto>,
    pub attachments_per_note: AttachmentQuota,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TaskAttachmentQuotaDto {
    pub category: ItemCategory,
    #[serde(flatten)]
    pub quota: AttachmentQuota,
}

/// One selection of related files to read together, sent as a multipart
/// form.
#[derive(ToSchema)]
#[expect(dead_code, reason = "describes the form in the API documentation only")]
pub struct DraftUploadForm {
    /// One field per file, at most 12.
    pub file: Vec<BinaryFile>,
    /// Today's school day in the group's time zone, for relative dates.
    pub today: NaiveDate,
    pub kind: FileDraftKind,
}

/// The bytes of one file in a multipart form.
#[derive(ToSchema)]
#[schema(value_type = String, format = Binary)]
#[expect(dead_code, reason = "describes the form in the API documentation only")]
pub struct BinaryFile(Vec<u8>);

/// The stored files of a selection and what they were read as.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct FileDraftUploadDto {
    /// In the order they were sent, pictures turned upright.
    pub files: Vec<UploadDto>,
    /// Missing if the files could not be read.
    pub draft: Option<FileDraftDto>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum FileDraftKind {
    Note,
    Assignment,
    Exam,
}

/// Suggestions for review. The uploaded files supply all the content.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct FileDraftDto {
    pub kind: FileDraftKind,
    pub title: String,
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    pub r#type: Option<ItemType>,
    pub due_date: Option<NaiveDate>,
    pub due_time: Option<DueTimeDto>,
    pub individual_dates: Option<IndividualDatesDto>,
    pub length_mins: Option<i16>,
}
