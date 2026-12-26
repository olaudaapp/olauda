use super::file_kind::OfficeFormat;
use crate::items::{
    category::{AttachmentQuota, ItemCategory, ItemType},
    timing::{DueTimeDto, IndividualDatesDto},
};
use chrono::NaiveDate;
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

/// A stored file with the URLs clients load it from. The URLs are signed and
/// stay valid as long as the file exists.
#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct FileDto {
    /// The name it was uploaded under, if the client sent a usable one.
    pub name: Option<String>,
    #[serde(flatten)]
    pub content: FileContentDto,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FileContentDto {
    Image(ImageDto),
    Pdf(PdfDto),
    /// A Word, PowerPoint or Excel document, shown as the PDF it is converted
    /// to.
    Document(DocumentDto),
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ImageDto {
    pub url: String,
    pub preview_url: String,
    /// Missing only for images stored before sizes were recorded.
    pub width: Option<i32>,
    pub height: Option<i32>,
}

/// A PDF, shown page by page as images.
#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PdfDto {
    pub download_url: String,
    pub preview_url: String,
    /// The first pages, as many as are shown before the PDF has to be
    /// downloaded.
    pub page_urls: Vec<String>,
    /// The PDF holds pages beyond `page_urls`.
    pub pages_omitted: bool,
    /// The size of the first page, which the others usually share.
    pub width: Option<i32>,
    pub height: Option<i32>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DocumentDto {
    pub format: OfficeFormat,
    pub download_url: String,
    /// The first page of the converted PDF, or until then the preview image
    /// the document carries, if any.
    pub preview_url: Option<String>,
    pub conversion: ConversionDto,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum ConversionDto {
    /// Waits for its turn or is being converted; a live update announces the
    /// result.
    Pending,
    Ready {
        pdf: PdfDto,
    },
    /// Could not be converted; the document can only be downloaded.
    Failed,
}

/// Feedback from automated upload screening, shown to the uploader as toasts.
#[derive(Debug, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UploadScanDto {
    /// Clockwise degrees (`90`, `180`, or `270`) automatically applied to
    /// straighten a sideways photo; the uploader can revert it via the revert
    /// endpoint.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rotated_by: Option<i16>,
    /// The file scored poorly on readability or sharpness.
    pub low_legibility: bool,
    /// The file looks unrelated to any school task.
    pub off_topic: bool,
}

/// A file uploaded for a task that is not attached yet. Its `id` is what the
/// uploader sends to attach it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UploadDto {
    pub id: Uuid,
    #[serde(flatten)]
    pub file: FileDto,
    pub scan: UploadScanDto,
}

/// A picture for a group or a user that is not set yet. Its `id` is what the
/// uploader sends to set it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AvatarUploadDto {
    pub id: Uuid,
    pub url: String,
}

/// The multipart form every upload sends: the file in a field named `file`.
#[derive(ToSchema)]
#[expect(dead_code, reason = "describes the form in the API documentation only")]
pub struct UploadForm {
    #[schema(value_type = String, format = Binary)]
    pub file: Vec<u8>,
}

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
    pub topic: Option<String>,
    pub r#type: Option<ItemType>,
    pub due_date: Option<NaiveDate>,
    pub due_time: Option<DueTimeDto>,
    pub individual_dates: Option<IndividualDatesDto>,
    pub length_mins: Option<i16>,
}
