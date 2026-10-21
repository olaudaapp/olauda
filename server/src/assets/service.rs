use super::{
    dto::{GroupAvatarUploadDto, UploadDto},
    file_kind::{self, FileKind, MAX_UPLOAD_BYTES, OfficeFormat, Signature},
    image::{self, NormalizedImage},
    quota, stored_file,
};
use crate::{
    common::cloudinary::{AssetFolder, Cloudinary, CloudinaryError, Delivery, ResourceType},
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{
    extract::{Multipart, multipart::MultipartError},
    http::StatusCode,
};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// How long after its upload a file can still be put to use. It is half the
/// grace period of `orphaned_assets()`, so the sweep never deletes a file
/// that is being claimed at that very moment.
pub const CLAIM_WINDOW_HOURS: i32 = 12;
const MULTIPART_FIELD: &str = "file";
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
}

impl AssetPurpose {
    pub const fn folder(self) -> AssetFolder {
        match self {
            Self::Attachment | Self::Thumbnail | Self::Rendition => AssetFolder::Tasks,
            Self::GroupAvatar => AssetFolder::GroupPictures,
        }
    }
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
        let multipart_error = |err: MultipartError| {
            if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                file_too_large()
            } else {
                AppError::bad_request("Malformed upload.")
            }
        };

        while let Some(mut field) = multipart.next_field().await.map_err(multipart_error)? {
            if field.name() != Some(MULTIPART_FIELD) {
                continue;
            }

            let name = field.file_name().and_then(display_file_name);
            let mut bytes = Vec::new();
            while let Some(chunk) = field.chunk().await.map_err(multipart_error)? {
                if bytes.len() + chunk.len() > MAX_UPLOAD_BYTES {
                    return Err(file_too_large());
                }
                bytes.extend_from_slice(&chunk);
            }

            return Ok(Self { bytes, name });
        }

        Err(AppError::bad_request("No file was sent."))
    }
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
enum PreparedFile {
    Image(NormalizedImage),
    Pdf(Vec<u8>),
    Office {
        format: OfficeFormat,
        bytes: Vec<u8>,
        preview: Option<NormalizedImage>,
    },
}

/// Decoding images and reading archives is CPU-bound, so it runs off the
/// async executor.
async fn prepare(bytes: Vec<u8>) -> AppResult<PreparedFile> {
    tokio::task::spawn_blocking(move || prepare_blocking(bytes))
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
}

impl AssetService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
        }
    }

    /// Stores a file for a task.
    pub async fn upload_attachment(
        &self,
        uploader: Uuid,
        file: ReceivedFile,
    ) -> AppResult<UploadDto> {
        let name = file.name;
        let stored = match prepare(file.bytes).await? {
            PreparedFile::Image(image) => {
                let image = NewAsset::image(AssetPurpose::Attachment, image, name);
                self.store(Some(uploader), image).await?.id
            }
            PreparedFile::Pdf(bytes) => {
                let pdf = NewAsset::file(AssetPurpose::Attachment, FileKind::Pdf, bytes, name);
                self.store(Some(uploader), pdf).await?.id
            }
            PreparedFile::Office {
                format,
                bytes,
                preview,
            } => {
                let kind = FileKind::Office(format);
                let document = NewAsset::file(AssetPurpose::Attachment, kind, bytes, name);
                self.store_document(uploader, document, preview).await?
            }
        };

        let file = stored_file::load(&self.db, &[stored])
            .await?
            .remove(&stored)
            .ok_or_else(|| AppError::internal("A stored upload vanished"))?;

        Ok(UploadDto {
            id: stored,
            file: file.to_dto(&self.cloudinary),
        })
    }

    /// Stores an office document and the preview it carries side by side. The
    /// document is recorded first, so one over the quota stores nothing at
    /// all, and a failing preview only costs the preview.
    async fn store_document(
        &self,
        uploader: Uuid,
        document: NewAsset,
        preview: Option<NormalizedImage>,
    ) -> AppResult<Uuid> {
        let recorded = self.record(Some(uploader), &document).await?;
        let store_preview = async {
            let preview = NewAsset::image(AssetPurpose::Thumbnail, preview?, None);
            self.store(Some(uploader), preview)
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

    /// Group pictures are images only; they are cropped in the browser.
    pub async fn upload_group_avatar(
        &self,
        uploader: Uuid,
        file: ReceivedFile,
    ) -> AppResult<GroupAvatarUploadDto> {
        let PreparedFile::Image(image) = prepare(file.bytes).await? else {
            return Err(AppError::UnsupportedFile);
        };

        let picture = NewAsset::image(AssetPurpose::GroupAvatar, image, None);
        let stored = self.store(Some(uploader), picture).await?;

        Ok(GroupAvatarUploadDto {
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

        Ok(self.store(None, rendition).await?.id)
    }

    async fn store(&self, uploader: Option<Uuid>, asset: NewAsset) -> AppResult<StoredAsset> {
        let recorded = self.record(uploader, &asset).await?;
        self.transfer(recorded, asset.bytes).await
    }

    /// Records the asset before it is uploaded, so no file can reach
    /// Cloudinary without the sweep knowing about it, not even if the server
    /// stops midway. Checking the quota in the same transaction makes the
    /// record itself count against it from the start.
    async fn record(&self, uploader: Option<Uuid>, asset: &NewAsset) -> AppResult<RecordedAsset> {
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

        if quota::applies_to(asset.purpose) {
            let uploader = uploader
                .ok_or_else(|| AppError::internal("A file under the quota has no uploader"))?;
            quota::reserve(&mut tx, uploader, asset.bytes.len()).await?;
        }

        let id = sqlx::query_scalar!(
            r#"INSERT INTO assets
                   (public_id, resource_type, purpose, format, original_name, byte_size,
                    width, height, uploaded_by)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               RETURNING id"#,
            public_id,
            resource_type as ResourceType,
            asset.purpose as AssetPurpose,
            asset.kind.format(),
            asset.name,
            byte_size,
            asset.width,
            asset.height,
            uploader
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
        }
    }

    fn image(purpose: AssetPurpose, image: NormalizedImage, name: Option<String>) -> Self {
        Self {
            purpose,
            kind: FileKind::Image(image.encoding),
            name,
            width: i32::try_from(image.width).ok(),
            height: i32::try_from(image.height).ok(),
            bytes: image.bytes,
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
