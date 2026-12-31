use super::{
    dto::{AvatarUploadDto, UploadDto, UploadScanDto},
    file_kind::FileKind,
    image::{self, NormalizedImage, Rotation},
    quota,
    received_file::{PreparedFile, PreparedUpload},
    stored_file,
};
use crate::{
    common::{
        cloudinary::{AssetFolder, Cloudinary, CloudinaryError, Delivery, ResourceType},
        wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    realtime::event::{GroupTopic, Notice, publish},
    state::AppState,
};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// How long after its upload a file can still be put to use. It is half the
/// grace period of `orphaned_assets()`, so the sweep never deletes a file
/// that is being claimed at that very moment.
pub const CLAIM_WINDOW_HOURS: i32 = 12;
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

/// Turning an image is CPU-bound too, see [`ReceivedFile::prepare`].
pub async fn turned(image: Vec<u8>, turn: Rotation) -> AppResult<NormalizedImage> {
    image::run_image_work(move || image::rotate(&image, turn))
        .await
        .map_err(|e| AppError::internal(format!("Turning an image failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)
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

/// Keeps an upload that still waits for its task from being attached after
/// all, and lets the sweep delete the file once nothing uses it. False if it
/// is gone already.
pub async fn withdraw(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<bool> {
    let withdrawn = sqlx::query!(
        r#"UPDATE assets SET claimed_at = COALESCE(claimed_at, now()) WHERE id = $1"#,
        asset_id
    )
    .execute(conn)
    .await?;
    Ok(withdrawn.rows_affected() > 0)
}

pub struct AssetService {
    db: PgPool,
    cloudinary: Cloudinary,
    asset_sweep: Wakeup,
}

impl AssetService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    /// Stores a verified upload as it is. Screening it is up to the caller,
    /// who also says how an image was turned for that.
    pub async fn store_attachment(
        &self,
        uploader: Uuid,
        exempt_from_quota: bool,
        upload: PreparedUpload,
        turned_by: Option<Rotation>,
    ) -> AppResult<Uuid> {
        const PURPOSE: AssetPurpose = AssetPurpose::Attachment;
        let PreparedUpload { name, file } = upload;
        let asset = match file {
            PreparedFile::Image(image) => {
                NewAsset::image(PURPOSE, image, name, turned_by.map(Rotation::degrees))
            }
            PreparedFile::Pdf(bytes) => NewAsset::file(PURPOSE, FileKind::Pdf, bytes, name),
            PreparedFile::Office {
                format,
                bytes,
                preview,
            } => {
                let document = NewAsset::file(PURPOSE, FileKind::Office(format), bytes, name);
                return self
                    .store_document(uploader, exempt_from_quota, document, preview)
                    .await;
            }
        };
        Ok(self
            .store(Some(uploader), exempt_from_quota, asset)
            .await?
            .id)
    }

    pub async fn upload_dto(&self, id: Uuid, scan: UploadScanDto) -> AppResult<UploadDto> {
        let file = stored_file::load(&self.db, &[id])
            .await?
            .remove(&id)
            .ok_or_else(|| AppError::internal("A stored upload vanished"))?;
        Ok(UploadDto {
            id,
            file: file.to_dto(&self.cloudinary),
            scan,
        })
    }

    /// The stored uploads in the order of `ids`.
    pub async fn uploads(&self, ids: &[Uuid]) -> AppResult<Vec<UploadDto>> {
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
    pub async fn discard_unattached(&self, uploader: Uuid, ids: &[Uuid]) -> AppResult<()> {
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

        // Keyed by the copy it was turned from, as another turn may have replaced
        // it in the meantime.
        let mut tx = self.db.begin().await?;
        let updated = sqlx::query!(
            r#"UPDATE assets
               SET public_id = $2,
                   format = $3,
                   byte_size = $4,
                   width = $5,
                   height = $6,
                   auto_rotation = NULL
               WHERE id = $1 AND public_id = $7 AND auto_rotation IS NOT NULL"#,
            asset_id,
            turned.public_id,
            turned.format,
            turned.byte_size,
            turned.width,
            turned.height,
            row.public_id
        )
        .execute(&mut *tx)
        .await?;

        if updated.rows_affected() == 0 {
            self.destroy_copy(&turned.public_id).await;
            return Err(AppError::bad_request("Rotation was already reverted."));
        }

        // If already attached to a task or note, notify open views in the group.
        let attached = sqlx::query!(
            r#"SELECT EXISTS (
                          SELECT 1 FROM item_attachments ia
                          JOIN items i ON i.id = ia.item_id
                          WHERE ia.asset_id = $1 AND i.tenant_id = $2
                      ) AS "to_task!",
                      EXISTS (
                          SELECT 1 FROM note_attachments na
                          JOIN notes n ON n.id = na.note_id
                          WHERE na.asset_id = $1 AND n.tenant_id = $2
                      ) AS "to_note!""#,
            asset_id,
            tenant_id
        )
        .fetch_one(&mut *tx)
        .await?;
        let shown_in = [
            attached.to_task.then_some(GroupTopic::Tasks),
            attached.to_note.then_some(GroupTopic::Notes),
        ];
        publish(
            &mut *tx,
            shown_in
                .into_iter()
                .flatten()
                .map(|topic| Notice::group(tenant_id, topic)),
        )
        .await?;
        tx.commit().await?;

        self.destroy_copy(&row.public_id).await;
        self.upload_dto(asset_id, UploadScanDto::default()).await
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

        if updated.rows_affected() == 0 {
            self.destroy_copy(&turned.public_id).await;
            return Err(AppError::UploadUnavailable);
        }

        self.destroy_copy(&row.public_id).await;
        self.upload_dto(
            asset_id,
            UploadScanDto {
                rotated_by: Some(turn.degrees()),
                ..UploadScanDto::default()
            },
        )
        .await
    }

    /// Deletes a copy of an image that no upload shows. One that stays behind
    /// only takes up space.
    async fn destroy_copy(&self, public_id: &str) {
        if let Err(err) = self
            .cloudinary
            .destroy(public_id, ResourceType::Image)
            .await
        {
            tracing::warn!(
                public_id,
                "Failed to delete a copy of a turned image: {err}"
            );
        }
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

        let turned = turned(original_bytes, turn).await?;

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

    /// Stores the picture of a group or user.
    pub async fn store_avatar(
        &self,
        purpose: AssetPurpose,
        uploader: Uuid,
        exempt_from_quota: bool,
        image: NormalizedImage,
    ) -> AppResult<AvatarUploadDto> {
        let picture = NewAsset::image(purpose, image, None, None);
        let stored = self
            .store(Some(uploader), exempt_from_quota, picture)
            .await?;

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
