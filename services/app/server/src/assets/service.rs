use super::{
    dto::{AvatarUploadDto, FileDraftKind, UploadDto, UploadScanDto},
    file_kind::{self, FileKind, MAX_UPLOAD_BYTES, OfficeFormat, Signature},
    image::{self, NormalizedImage, Rotation},
    quota,
    scan::{self, MediaScan, PolicyVerdict},
    stored_file,
};
use crate::{
    common::{
        ai_processing::UploadScreening,
        cloudinary::{AssetFolder, Cloudinary, CloudinaryError, Delivery, ResourceType},
        gemini::Gemini,
        wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    realtime::event::{GroupTopic, Notice, publish},
    reports::service::ReportsService,
    state::AppState,
};
use axum::{
    extract::{Multipart, multipart::MultipartError},
    http::StatusCode,
};
use chrono::NaiveDate;
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// How long after its upload a file can still be put to use. It is half the
/// grace period of `orphaned_assets()`, so the sweep never deletes a file
/// that is being claimed at that very moment.
pub const CLAIM_WINDOW_HOURS: i32 = 12;
const MULTIPART_FIELD: &str = "file";
/// The text field a selection sends its school day in.
const DATE_FIELD: &str = "today";
const DATE_FIELD_MAX_BYTES: usize = 32;
const FILE_NAME_MAX_CHARS: usize = 255;

/// What a stored file is for. Each purpose is claimed by its own owner only,
/// so a group picture can never turn into a task attachment or vice versa.
#[derive(Debug, Clone, Copy, PartialEq, Eq, sqlx::Type)]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum AssetPurpose {
    Attachment,
    /// The preview image an office document carries.
    Thumbnail,
    /// The PDF an office document was converted to.
    Rendition,
    GroupAvatar,
    UserAvatar,
}

impl AssetPurpose {
    pub const fn folder(self) -> AssetFolder {
        match self {
            Self::Attachment | Self::Thumbnail | Self::Rendition => AssetFolder::Tasks,
            Self::GroupAvatar => AssetFolder::GroupPictures,
            Self::UserAvatar => AssetFolder::UserPictures,
        }
    }
}

/// A turned copy of an image, stored but not yet recorded.
struct TurnedImage {
    public_id: String,
    format: &'static str,
    byte_size: i64,
    width: Option<i32>,
    height: Option<i32>,
}

/// A file as received, before anything about it is trusted.
pub struct ReceivedFile {
    bytes: Vec<u8>,
    name: Option<String>,
}

impl ReceivedFile {
    /// Reads the single `file` field, refusing to buffer more than
    /// [`MAX_UPLOAD_BYTES`].
    pub async fn read(mut multipart: Multipart) -> AppResult<Self> {
        while let Some(mut field) = multipart.next_field().await.map_err(multipart_error)? {
            if field.name() != Some(MULTIPART_FIELD) {
                continue;
            }

            let name = field.file_name().and_then(display_file_name);
            let bytes = read_field(&mut field, MAX_UPLOAD_BYTES)
                .await?
                .ok_or_else(file_too_large)?;
            return Ok(Self { bytes, name });
        }

        Err(AppError::bad_request("No file was sent."))
    }

    /// Reads a selection: every `file` field, at most `max_files` of them, and
    /// the chosen form and school day.
    pub async fn read_selection(
        mut multipart: Multipart,
        max_files: usize,
    ) -> AppResult<(Vec<Self>, NaiveDate, FileDraftKind)> {
        let mut files = Vec::new();
        let mut today = None;
        let mut kind = None;
        while let Some(mut field) = multipart.next_field().await.map_err(multipart_error)? {
            match field.name() {
                Some(MULTIPART_FIELD) => {
                    if files.len() == max_files {
                        return Err(AppError::bad_request("Too many files."));
                    }
                    let name = field.file_name().and_then(display_file_name);
                    let bytes = read_field(&mut field, MAX_UPLOAD_BYTES)
                        .await?
                        .ok_or_else(file_too_large)?;
                    files.push(Self { bytes, name });
                }
                Some("kind") => {
                    if kind.is_some() {
                        return Err(AppError::bad_request("Duplicate draft kind."));
                    }
                    kind = Some(match read_field(&mut field, 16).await?.as_deref() {
                        Some(b"assignment") => FileDraftKind::Assignment,
                        Some(b"exam") => FileDraftKind::Exam,
                        Some(b"note") => FileDraftKind::Note,
                        _ => return Err(AppError::bad_request("Invalid draft kind.")),
                    });
                }
                Some(DATE_FIELD) => {
                    let text = read_field(&mut field, DATE_FIELD_MAX_BYTES)
                        .await?
                        .and_then(|bytes| String::from_utf8(bytes).ok());
                    today = text.and_then(|text| text.trim().parse::<NaiveDate>().ok());
                }
                _ => {}
            }
        }

        if files.is_empty() {
            return Err(AppError::bad_request("No file was sent."));
        }
        let today = today.ok_or_else(|| AppError::bad_request("No valid school day was sent."))?;
        let kind = kind.ok_or_else(|| AppError::bad_request("Missing draft kind."))?;
        Ok((files, today, kind))
    }

    /// Recognises the file by its content and re-encodes it if it is an image.
    pub(super) async fn prepare(self) -> AppResult<PreparedUpload> {
        Ok(PreparedUpload {
            file: prepare(self.bytes).await?,
            name: self.name,
        })
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.bytes
    }
}

fn multipart_error(err: MultipartError) -> AppError {
    if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
        file_too_large()
    } else {
        AppError::bad_request("Malformed upload.")
    }
}

/// The field's bytes, or `None` once they would grow past `max_bytes`.
async fn read_field(
    field: &mut axum::extract::multipart::Field<'_>,
    max_bytes: usize,
) -> AppResult<Option<Vec<u8>>> {
    let mut bytes = Vec::new();
    while let Some(chunk) = field.chunk().await.map_err(multipart_error)? {
        if bytes.len() + chunk.len() > max_bytes {
            return Ok(None);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(Some(bytes))
}

/// Only the last path segment of a client-supplied name, without control
/// characters; anything unusable is dropped rather than failing the upload.
fn display_file_name(raw: &str) -> Option<String> {
    let base = raw.rsplit(['/', '\\']).next()?.trim();
    let valid = !base.is_empty()
        && base.chars().count() <= FILE_NAME_MAX_CHARS
        && !base.chars().any(char::is_control);

    valid.then(|| base.to_owned())
}

fn file_too_large() -> AppError {
    AppError::FileTooLarge {
        max_bytes: MAX_UPLOAD_BYTES as u64,
    }
}

/// An upload whose content was verified and, if it is an image, re-encoded.
pub(super) enum PreparedFile {
    Image(NormalizedImage),
    Pdf(Vec<u8>),
    Office {
        format: OfficeFormat,
        bytes: Vec<u8>,
        preview: Option<NormalizedImage>,
    },
}

/// A verified upload with the name it was sent under.
pub(super) struct PreparedUpload {
    pub name: Option<String>,
    pub file: PreparedFile,
}

/// Decoding images and reading archives is CPU-bound and may take a lot of
/// memory, so it runs off the async executor, a few at a time.
async fn prepare(bytes: Vec<u8>) -> AppResult<PreparedFile> {
    image::run_image_work(move || prepare_blocking(bytes))
        .await
        .map_err(|e| AppError::internal(format!("Preparing an upload failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)
}

fn prepare_blocking(bytes: Vec<u8>) -> Option<PreparedFile> {
    match file_kind::sniff(&bytes)? {
        Signature::Image => image::normalize(&bytes).map(PreparedFile::Image),
        Signature::Pdf => Some(PreparedFile::Pdf(bytes)),
        Signature::Zip => {
            let document = file_kind::inspect_office(&bytes)?;
            // A broken preview costs only the preview.
            let preview = document.thumbnail.as_deref().and_then(image::normalize);
            Some(PreparedFile::Office {
                format: document.format,
                bytes,
                preview,
            })
        }
    }
}

/// Puts uploads of `uploader` for `purpose` to use. Each upload can be
/// claimed once, within its claim window; fails as a whole unless every one
/// of them was still free, so the caller's transaction changes nothing.
pub async fn claim(
    conn: &mut PgConnection,
    asset_ids: &[Uuid],
    purpose: AssetPurpose,
    uploader: Uuid,
) -> AppResult<()> {
    let claimed = sqlx::query_scalar!(
        r#"UPDATE assets SET claimed_at = now()
           WHERE id = ANY($1) AND purpose = $2 AND uploaded_by = $3 AND claimed_at IS NULL
             AND uploaded_at > now() - make_interval(hours => $4)
           RETURNING id"#,
        asset_ids,
        purpose as AssetPurpose,
        uploader,
        CLAIM_WINDOW_HOURS
    )
    .fetch_all(conn)
    .await?;

    if claimed.len() == asset_ids.len() {
        Ok(())
    } else {
        Err(AppError::UploadUnavailable)
    }
}

pub struct AssetService {
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    reports: ReportsService,
    asset_sweep: Wakeup,
}

impl AssetService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            gemini: s.gemini.clone(),
            reports: ReportsService::from_state(s),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    /// Stores a file for a task or note after running automated media screening
    /// (safety policy, orientation correction, legibility, and relevance).
    pub async fn upload_attachment(
        &self,
        tenant_id: Uuid,
        uploader: Uuid,
        exempt_from_quota: bool,
        file: ReceivedFile,
    ) -> AppResult<UploadDto> {
        let name = file.name;
        let (stored, scan) = match prepare(file.bytes).await? {
            PreparedFile::Image(image) => {
                let scan = scan::scan_attachment_image(
                    &self.gemini,
                    &image.bytes,
                    image.encoding.mime_type(),
                )
                .await;
                if scan.policy == PolicyVerdict::Block {
                    return Err(AppError::MediaBlocked);
                }

                let (final_image, applied_rotation) = match scan.rotation {
                    Some(rot) => {
                        let raw = image.bytes;
                        match image::run_image_work(move || image::rotate(&raw, rot))
                            .await
                            .ok()
                            .flatten()
                        {
                            Some(turned) => (turned, Some(rot)),
                            None => return Err(AppError::UnsupportedFile),
                        }
                    }
                    None => (image, None),
                };

                let asset = NewAsset::image(
                    AssetPurpose::Attachment,
                    final_image,
                    name.clone(),
                    applied_rotation.map(Rotation::degrees),
                );
                let id = self
                    .store(Some(uploader), exempt_from_quota, asset)
                    .await?
                    .id;
                (
                    id,
                    MediaScan {
                        rotation: applied_rotation,
                        ..scan
                    },
                )
            }
            PreparedFile::Pdf(bytes) => {
                let scan = scan::scan_attachment_pdf(&self.gemini, &bytes).await;
                if scan.policy == PolicyVerdict::Block {
                    return Err(AppError::MediaBlocked);
                }
                let pdf =
                    NewAsset::file(AssetPurpose::Attachment, FileKind::Pdf, bytes, name.clone());
                let id = self.store(Some(uploader), exempt_from_quota, pdf).await?.id;
                (id, scan)
            }
            PreparedFile::Office {
                format,
                bytes,
                preview,
            } => {
                let policy = match preview.as_ref() {
                    Some(thumb) => {
                        scan::scan_policy_only(
                            &self.gemini,
                            &thumb.bytes,
                            thumb.encoding.mime_type(),
                        )
                        .await
                    }
                    None => PolicyVerdict::Allow,
                };
                if policy == PolicyVerdict::Block {
                    return Err(AppError::MediaBlocked);
                }

                let kind = FileKind::Office(format);
                let document = NewAsset::file(AssetPurpose::Attachment, kind, bytes, name.clone());
                let id = self
                    .store_document(uploader, exempt_from_quota, document, preview)
                    .await?;
                (
                    id,
                    MediaScan {
                        policy,
                        ..MediaScan::default()
                    },
                )
            }
        };

        if let PolicyVerdict::AutoReport { probability } = scan.policy {
            self.report_automatically(stored, tenant_id, uploader, name.as_deref(), probability)
                .await;
        }

        let file = stored_file::load(&self.db, &[stored])
            .await?
            .remove(&stored)
            .ok_or_else(|| AppError::internal("A stored upload vanished"))?;

        Ok(UploadDto {
            id: stored,
            file: file.to_dto(&self.cloudinary),
            scan: UploadScanDto {
                rotated_by: scan.rotation.map(Rotation::degrees),
                low_legibility: scan.low_legibility,
                off_topic: scan.off_topic,
            },
        })
    }

    /// Stores a file for a task or note as it is, for a group that does
    /// without Gemini.
    pub async fn upload_attachment_unscreened(
        &self,
        uploader: Uuid,
        exempt_from_quota: bool,
        file: ReceivedFile,
    ) -> AppResult<UploadDto> {
        let stored = self
            .store_unscreened(uploader, exempt_from_quota, file.prepare().await?)
            .await?;

        self.uploads(&[stored])
            .await?
            .pop()
            .ok_or_else(|| AppError::internal("A stored upload vanished"))
    }

    /// Stores a verified upload as it is, for a caller that screens it itself
    /// or a group that does without screening.
    pub(super) async fn store_unscreened(
        &self,
        uploader: Uuid,
        exempt_from_quota: bool,
        upload: PreparedUpload,
    ) -> AppResult<Uuid> {
        let PreparedUpload { name, file } = upload;
        match file {
            PreparedFile::Image(image) => {
                let asset = NewAsset::image(AssetPurpose::Attachment, image, name, None);
                Ok(self
                    .store(Some(uploader), exempt_from_quota, asset)
                    .await?
                    .id)
            }
            PreparedFile::Pdf(bytes) => {
                let pdf = NewAsset::file(AssetPurpose::Attachment, FileKind::Pdf, bytes, name);
                Ok(self.store(Some(uploader), exempt_from_quota, pdf).await?.id)
            }
            PreparedFile::Office {
                format,
                bytes,
                preview,
            } => {
                let document = NewAsset::file(
                    AssetPurpose::Attachment,
                    FileKind::Office(format),
                    bytes,
                    name,
                );
                self.store_document(uploader, exempt_from_quota, document, preview)
                    .await
            }
        }
    }

    /// The stored uploads in the order of `ids`.
    pub(super) async fn uploads(&self, ids: &[Uuid]) -> AppResult<Vec<UploadDto>> {
        let mut files = stored_file::load(&self.db, ids).await?;
        ids.iter()
            .map(|id| {
                let file = files
                    .remove(id)
                    .ok_or_else(|| AppError::internal("A stored upload vanished"))?;
                Ok(UploadDto {
                    id: *id,
                    file: file.to_dto(&self.cloudinary),
                    scan: UploadScanDto::default(),
                })
            })
            .collect()
    }

    /// Puts uploads of `uploader` that nothing holds yet out of use; the sweep
    /// deletes them right away.
    pub(super) async fn discard_unattached(&self, uploader: Uuid, ids: &[Uuid]) -> AppResult<()> {
        sqlx::query!(
            r#"UPDATE assets SET claimed_at = now()
               WHERE id = ANY($1) AND uploaded_by = $2 AND claimed_at IS NULL"#,
            ids,
            uploader
        )
        .execute(&self.db)
        .await?;
        self.asset_sweep.wake();
        Ok(())
    }

    /// Files a report for an upload the screening found borderline. A failed
    /// report never fails the upload.
    pub(super) async fn report_automatically(
        &self,
        stored: Uuid,
        tenant_id: Uuid,
        uploader: Uuid,
        name: Option<&str>,
        probability: f64,
    ) {
        if let Err(err) = self
            .reports
            .report_automatic_media(stored, Some(tenant_id), uploader, name, probability)
            .await
        {
            tracing::warn!(%stored, "Failed to file automatic media report: {err}");
        }
    }

    /// Reverts an automatic rotation applied during upload by rotating the
    /// stored image back to its original orientation and storing it under a
    /// fresh public ID so CDN and browser caches update immediately.
    pub async fn revert_rotation(
        &self,
        tenant_id: Uuid,
        uploader: Uuid,
        asset_id: Uuid,
    ) -> AppResult<UploadDto> {
        let row = sqlx::query!(
            r#"SELECT id, public_id, resource_type AS "resource_type: ResourceType",
                      format, auto_rotation
               FROM assets
               WHERE id = $1
                 AND uploaded_by = $2
                 AND purpose = 'attachment'
                 AND resource_type = 'image'"#,
            asset_id,
            uploader
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Upload not found."))?;

        let applied = row
            .auto_rotation
            .and_then(Rotation::from_degrees)
            .ok_or_else(|| AppError::bad_request("This image was not automatically rotated."))?;

        let turned = self
            .store_turned_copy(
                &row.public_id,
                row.resource_type,
                &row.format,
                applied.inverse(),
            )
            .await?;

        let mut tx = self.db.begin().await?;
        let updated = sqlx::query!(
            r#"UPDATE assets
               SET public_id = $2,
                   format = $3,
                   byte_size = $4,
                   width = $5,
                   height = $6,
                   auto_rotation = NULL
               WHERE id = $1 AND auto_rotation IS NOT NULL"#,
            asset_id,
            turned.public_id,
            turned.format,
            turned.byte_size,
            turned.width,
            turned.height
        )
        .execute(&mut *tx)
        .await?;

        if updated.rows_affected() == 0 {
            let _ = self
                .cloudinary
                .destroy(&turned.public_id, ResourceType::Image)
                .await;
            return Err(AppError::bad_request("Rotation was already reverted."));
        }

        // If already attached to a task or note, notify open views in the group.
        let attached_to_item = sqlx::query_scalar!(
            r#"SELECT EXISTS(
                   SELECT 1 FROM item_attachments ia
                   JOIN items i ON i.id = ia.item_id
                   WHERE ia.asset_id = $1 AND i.tenant_id = $2
               ) AS "attached!""#,
            asset_id,
            tenant_id
        )
        .fetch_one(&mut *tx)
        .await?;

        let attached_to_note = sqlx::query_scalar!(
            r#"SELECT EXISTS(
                   SELECT 1 FROM note_attachments na
                   JOIN notes n ON n.id = na.note_id
                   WHERE na.asset_id = $1 AND n.tenant_id = $2
               ) AS "attached!""#,
            asset_id,
            tenant_id
        )
        .fetch_one(&mut *tx)
        .await?;

        let mut notices = Vec::new();
        if attached_to_item {
            notices.push(Notice::group(tenant_id, GroupTopic::Tasks));
        }
        if attached_to_note {
            notices.push(Notice::group(tenant_id, GroupTopic::Notes));
        }
        if !notices.is_empty() {
            publish(&mut *tx, notices).await?;
        }
        tx.commit().await?;

        if let Err(err) = self
            .cloudinary
            .destroy(&row.public_id, ResourceType::Image)
            .await
        {
            tracing::warn!(
                public_id = row.public_id,
                "Failed to delete rotated asset copy: {err}"
            );
        }

        let file = stored_file::load(&self.db, &[asset_id])
            .await?
            .remove(&asset_id)
            .ok_or_else(|| AppError::internal("A stored upload vanished"))?;

        Ok(UploadDto {
            id: asset_id,
            file: file.to_dto(&self.cloudinary),
            scan: UploadScanDto::default(),
        })
    }

    /// Turns an image that is still waiting in a form clockwise by `turn`,
    /// such as one a file draft found sideways. The turn adds up with one
    /// applied at upload, so reverting returns the image as it was sent.
    pub async fn turn_unattached_image(
        &self,
        uploader: Uuid,
        asset_id: Uuid,
        turn: Rotation,
    ) -> AppResult<UploadDto> {
        let row = sqlx::query!(
            r#"SELECT public_id, resource_type AS "resource_type: ResourceType",
                      format, auto_rotation
               FROM assets
               WHERE id = $1
                 AND uploaded_by = $2
                 AND purpose = 'attachment'
                 AND resource_type = 'image'
                 AND format <> 'pdf'
                 AND claimed_at IS NULL"#,
            asset_id,
            uploader
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Upload not found."))?;

        let total = match row.auto_rotation.and_then(Rotation::from_degrees) {
            Some(applied) => applied.then(turn),
            None => Some(turn),
        };
        let turned = self
            .store_turned_copy(&row.public_id, row.resource_type, &row.format, turn)
            .await?;

        // Keyed by the copy it was turned from, so a revert or a claim in the
        // meantime wins and this turn is dropped.
        let updated = sqlx::query!(
            r#"UPDATE assets
               SET public_id = $3,
                   format = $4,
                   byte_size = $5,
                   width = $6,
                   height = $7,
                   auto_rotation = $8
               WHERE id = $1 AND public_id = $2 AND claimed_at IS NULL"#,
            asset_id,
            row.public_id,
            turned.public_id,
            turned.format,
            turned.byte_size,
            turned.width,
            turned.height,
            total.map(Rotation::degrees)
        )
        .execute(&self.db)
        .await?;

        let replaced = if updated.rows_affected() == 0 {
            &turned.public_id
        } else {
            &row.public_id
        };
        if let Err(err) = self.cloudinary.destroy(replaced, ResourceType::Image).await {
            tracing::warn!(
                public_id = replaced,
                "Failed to delete turned image copy: {err}"
            );
        }
        if updated.rows_affected() == 0 {
            return Err(AppError::UploadUnavailable);
        }

        let file = stored_file::load(&self.db, &[asset_id])
            .await?
            .remove(&asset_id)
            .ok_or_else(|| AppError::internal("A stored upload vanished"))?;

        Ok(UploadDto {
            id: asset_id,
            file: file.to_dto(&self.cloudinary),
            scan: UploadScanDto {
                rotated_by: Some(turn.degrees()),
                ..UploadScanDto::default()
            },
        })
    }

    /// Stores a copy of an image turned clockwise by `turn` under a fresh
    /// public ID, so CDN and browser caches show the new one at once.
    async fn store_turned_copy(
        &self,
        public_id: &str,
        resource_type: ResourceType,
        format: &str,
        turn: Rotation,
    ) -> AppResult<TurnedImage> {
        let original_bytes = self
            .cloudinary
            .download(public_id, resource_type, format)
            .await
            .map_err(|e| AppError::internal(format!("Failed to download image to turn: {e}")))?;

        let turned = image::run_image_work(move || image::rotate(&original_bytes, turn))
            .await
            .map_err(|e| AppError::internal(format!("Rotating image failed: {e}")))?
            .ok_or(AppError::UnsupportedFile)?;

        let new_public_id = AssetFolder::Tasks.new_public_id(None);
        let byte_size = i64::try_from(turned.bytes.len())
            .map_err(|_| AppError::internal("File size is out of the database's range"))?;
        let stored = TurnedImage {
            public_id: new_public_id,
            format: turned.encoding.extension(),
            byte_size,
            width: i32::try_from(turned.width).ok(),
            height: i32::try_from(turned.height).ok(),
        };

        self.cloudinary
            .upload(
                &stored.public_id,
                AssetFolder::Tasks,
                ResourceType::Image,
                turned.bytes,
            )
            .await
            .map_err(|e| AppError::internal(format!("Cloudinary upload failed: {e}")))?;

        Ok(stored)
    }

    /// Stores an office document and the preview it carries side by side. The
    /// document is recorded first, so one over the quota stores nothing at
    /// all, and a failing preview only costs the preview.
    async fn store_document(
        &self,
        uploader: Uuid,
        exempt_from_quota: bool,
        document: NewAsset,
        preview: Option<NormalizedImage>,
    ) -> AppResult<Uuid> {
        let recorded = self
            .record(Some(uploader), exempt_from_quota, &document)
            .await?;
        let store_preview = async {
            let preview = NewAsset::image(AssetPurpose::Thumbnail, preview?, None, None);
            self.store(Some(uploader), true, preview)
                .await
                .inspect_err(|e| tracing::warn!("Storing an office preview failed: {e:?}"))
                .ok()
                .map(|preview| preview.id)
        };

        let (stored, preview) =
            tokio::join!(self.transfer(recorded, document.bytes), store_preview);
        let stored = stored?.id;

        if let Some(preview) = preview {
            sqlx::query!(
                r#"WITH preview AS (
                       UPDATE assets SET claimed_at = now() WHERE id = $2 RETURNING id
                   )
                   UPDATE assets SET thumbnail_id = (SELECT id FROM preview) WHERE id = $1"#,
                stored,
                preview
            )
            .execute(&self.db)
            .await?;
        }

        Ok(stored)
    }

    /// Pictures of groups and users are images only; they are cropped in the
    /// browser.
    pub async fn upload_avatar(
        &self,
        purpose: AssetPurpose,
        uploader: Uuid,
        exempt_from_quota: bool,
        file: ReceivedFile,
        screening: UploadScreening,
    ) -> AppResult<AvatarUploadDto> {
        let PreparedFile::Image(image) = prepare(file.bytes).await? else {
            return Err(AppError::UnsupportedFile);
        };

        let policy = match screening {
            UploadScreening::Gemini => {
                scan::scan_policy_only(&self.gemini, &image.bytes, image.encoding.mime_type()).await
            }
            UploadScreening::None => PolicyVerdict::Allow,
        };
        if policy == PolicyVerdict::Block {
            return Err(AppError::MediaBlocked);
        }

        let picture = NewAsset::image(purpose, image, None, None);
        let stored = self
            .store(Some(uploader), exempt_from_quota, picture)
            .await?;

        if let PolicyVerdict::AutoReport { probability } = policy
            && let Err(err) = self
                .reports
                .report_automatic_media(stored.id, None, uploader, None, probability)
                .await
        {
            tracing::warn!(id = %stored.id, "Failed to file automatic media report: {err}");
        }

        Ok(AvatarUploadDto {
            id: stored.id,
            url: self
                .cloudinary
                .image_url(&stored.public_id, Delivery::Image),
        })
    }

    /// Stores the PDF an office document was converted to. Nobody uploaded it,
    /// so it counts against no quota. Linking it to its document is left to
    /// the caller, which announces the change in the same transaction.
    pub async fn store_rendition(&self, pdf: Vec<u8>) -> AppResult<Uuid> {
        let rendition = NewAsset::file(AssetPurpose::Rendition, FileKind::Pdf, pdf, None);

        Ok(self.store(None, true, rendition).await?.id)
    }

    async fn store(
        &self,
        uploader: Option<Uuid>,
        exempt_from_quota: bool,
        asset: NewAsset,
    ) -> AppResult<StoredAsset> {
        let recorded = self.record(uploader, exempt_from_quota, &asset).await?;
        self.transfer(recorded, asset.bytes).await
    }

    /// Records the asset before it is uploaded, so no file can reach
    /// Cloudinary without the sweep knowing about it, not even if the server
    /// stops midway. Checking the quota in the same transaction makes the
    /// record itself count against it from the start.
    async fn record(
        &self,
        uploader: Option<Uuid>,
        exempt_from_quota: bool,
        asset: &NewAsset,
    ) -> AppResult<RecordedAsset> {
        let resource_type = asset.kind.resource_type();
        let raw_extension = match asset.kind {
            FileKind::Office(office) => Some(office.extension()),
            FileKind::Image(_) | FileKind::Pdf => None,
        };
        let folder = asset.purpose.folder();
        let public_id = folder.new_public_id(raw_extension);
        let byte_size = i64::try_from(asset.bytes.len())
            .map_err(|_| AppError::internal("File size is out of the database's range"))?;

        let mut tx = self.db.begin().await?;

        if !exempt_from_quota && quota::applies_to(asset.purpose) {
            let uploader = uploader
                .ok_or_else(|| AppError::internal("A file under the quota has no uploader"))?;
            quota::reserve(&mut tx, uploader, asset.bytes.len()).await?;
        }

        let id = sqlx::query_scalar!(
            r#"INSERT INTO assets
                   (public_id, resource_type, purpose, format, original_name, byte_size,
                    width, height, uploaded_by, auto_rotation)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
               RETURNING id"#,
            public_id,
            resource_type as ResourceType,
            asset.purpose as AssetPurpose,
            asset.kind.format(),
            asset.name,
            byte_size,
            asset.width,
            asset.height,
            uploader,
            asset.auto_rotation
        )
        .fetch_one(&mut *tx)
        .await?;

        tx.commit().await?;

        Ok(RecordedAsset {
            id,
            public_id,
            folder,
            resource_type,
        })
    }

    /// Uploads the file of a recorded asset. A failed upload takes its record
    /// with it.
    async fn transfer(&self, recorded: RecordedAsset, bytes: Vec<u8>) -> AppResult<StoredAsset> {
        let RecordedAsset {
            id,
            public_id,
            folder,
            resource_type,
        } = recorded;

        let uploaded = match self
            .cloudinary
            .upload(&public_id, folder, resource_type, bytes)
            .await
        {
            Ok(uploaded) => uploaded,
            Err(e) => {
                if let Err(cleanup) = sqlx::query!(r#"DELETE FROM assets WHERE id = $1"#, id)
                    .execute(&self.db)
                    .await
                {
                    tracing::warn!(%id, "Failed to forget an asset whose upload failed: {cleanup}");
                }
                return Err(match e {
                    CloudinaryError::Rejected(reason) => {
                        tracing::info!(%reason, "Cloudinary refused an uploaded file");
                        AppError::UnsupportedFile
                    }
                    e @ (CloudinaryError::Http(_) | CloudinaryError::Refused { .. }) => {
                        AppError::internal(format!("Cloudinary upload failed: {e}"))
                    }
                });
            }
        };

        // Only PDFs need what Cloudinary measured: their pages and the size
        // of the first one. Images were measured when they were encoded.
        if resource_type == ResourceType::Image {
            sqlx::query!(
                r#"UPDATE assets
                   SET width = COALESCE(width, $2), height = COALESCE(height, $3), page_count = $4
                   WHERE id = $1"#,
                id,
                uploaded.width.filter(|&w| w > 0),
                uploaded.height.filter(|&h| h > 0),
                uploaded.pages.filter(|&p| p > 0)
            )
            .execute(&self.db)
            .await?;
        }

        Ok(StoredAsset { id, public_id })
    }
}

/// A verified file about to be recorded and stored.
struct NewAsset {
    purpose: AssetPurpose,
    kind: FileKind,
    name: Option<String>,
    bytes: Vec<u8>,
    width: Option<i32>,
    height: Option<i32>,
    auto_rotation: Option<i16>,
}

impl NewAsset {
    /// A file whose measurements, if any, Cloudinary takes when storing it.
    fn file(purpose: AssetPurpose, kind: FileKind, bytes: Vec<u8>, name: Option<String>) -> Self {
        Self {
            purpose,
            kind,
            name,
            bytes,
            width: None,
            height: None,
            auto_rotation: None,
        }
    }

    fn image(
        purpose: AssetPurpose,
        image: NormalizedImage,
        name: Option<String>,
        auto_rotation: Option<i16>,
    ) -> Self {
        Self {
            purpose,
            kind: FileKind::Image(image.encoding),
            name,
            width: i32::try_from(image.width).ok(),
            height: i32::try_from(image.height).ok(),
            bytes: image.bytes,
            auto_rotation,
        }
    }
}

/// An asset in the inventory whose file is not in Cloudinary yet.
struct RecordedAsset {
    id: Uuid,
    public_id: String,
    folder: AssetFolder,
    resource_type: ResourceType,
}

/// An asset whose file is in Cloudinary.
struct StoredAsset {
    id: Uuid,
    public_id: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_keep_only_their_last_segment() {
        assert_eq!(
            display_file_name("Blatt 3.docx").as_deref(),
            Some("Blatt 3.docx")
        );
        assert_eq!(
            display_file_name(r"C:\Users\a\Blatt.pptx").as_deref(),
            Some("Blatt.pptx")
        );
        assert_eq!(display_file_name("../../x.xlsx").as_deref(), Some("x.xlsx"));
    }

    #[test]
    fn unusable_file_names_are_dropped() {
        assert_eq!(display_file_name(""), None);
        assert_eq!(display_file_name("dir/"), None);
        assert_eq!(display_file_name("a\nb.docx"), None);
        assert_eq!(display_file_name(&"a".repeat(256)), None);
    }
}
