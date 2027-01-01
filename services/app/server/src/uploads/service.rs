use super::scan::{self, MediaScan, PolicyVerdict};
use crate::{
    assets::{
        dto::{AvatarUploadDto, UploadDto, UploadScanDto},
        image::Rotation,
        received_file::{PreparedFile, PreparedUpload, ReceivedFile},
        screening,
        service::{AssetPurpose, AssetService, turned},
    },
    common::{ai_processing::UploadScreening, gemini::Gemini},
    error::{AppError, AppResult},
    reports::service::{AutomaticReport, ReportsService},
    state::AppState,
};
use sqlx::PgPool;
use uuid::Uuid;

pub struct UploadService {
    db: PgPool,
    pub(super) assets: AssetService,
    gemini: Gemini,
    reports: ReportsService,
}

impl UploadService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            assets: AssetService::from_state(s),
            gemini: s.gemini.clone(),
            reports: ReportsService::from_state(s),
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
        let PreparedUpload { name, file } = file.prepare().await?;
        let scan = self.scan(&file).await;
        if matches!(scan.policy, PolicyVerdict::Block { .. }) {
            return Err(AppError::MediaBlocked);
        }
        let file = match (file, scan.rotation) {
            (PreparedFile::Image(image), Some(rotation)) => {
                PreparedFile::Image(turned(image.bytes, rotation).await?)
            }
            (file, _) => file,
        };
        let upload = PreparedUpload {
            name: name.clone(),
            file,
        };
        let stored = self
            .assets
            .store_attachment(uploader, exempt_from_quota, upload, scan.rotation)
            .await?;

        self.follow_up(
            scan.policy,
            stored,
            Some(tenant_id),
            uploader,
            name.as_deref(),
        )
        .await?;

        self.assets
            .upload_dto(
                stored,
                UploadScanDto {
                    rotated_by: scan.rotation.map(Rotation::degrees),
                    low_legibility: scan.low_legibility,
                    off_topic: scan.off_topic,
                },
            )
            .await
    }

    /// Of an office document, only the preview it carries can be looked at.
    async fn scan(&self, file: &PreparedFile) -> MediaScan {
        match file {
            PreparedFile::Image(image) => {
                scan::scan_attachment_image(&self.gemini, &image.bytes, image.encoding.mime_type())
                    .await
            }
            PreparedFile::Pdf(bytes) => scan::scan_attachment_pdf(&self.gemini, bytes).await,
            PreparedFile::Office { preview: None, .. } => MediaScan::default(),
            PreparedFile::Office {
                preview: Some(preview),
                ..
            } => MediaScan {
                policy: scan::scan_policy_only(
                    &self.gemini,
                    &preview.bytes,
                    preview.encoding.mime_type(),
                )
                .await,
                ..MediaScan::default()
            },
        }
    }

    /// Stores a file for a task or note as it is, for a group that does
    /// without Gemini.
    pub async fn upload_attachment_unscreened(
        &self,
        uploader: Uuid,
        exempt_from_quota: bool,
        file: ReceivedFile,
    ) -> AppResult<UploadDto> {
        let upload = file.prepare().await?;
        let stored = self
            .assets
            .store_attachment(uploader, exempt_from_quota, upload, None)
            .await?;
        self.assets
            .upload_dto(stored, UploadScanDto::default())
            .await
    }

    /// What the screening leaves to do for an upload that was stored: a report
    /// where it was borderline, which never fails the upload, and another
    /// screening where there was no answer.
    pub async fn follow_up(
        &self,
        policy: PolicyVerdict,
        stored: Uuid,
        tenant_id: Option<Uuid>,
        uploader: Uuid,
        name: Option<&str>,
    ) -> AppResult<()> {
        match policy {
            PolicyVerdict::Allow | PolicyVerdict::Block { .. } => {}
            PolicyVerdict::AutoReport { probability } => {
                let report = AutomaticReport {
                    asset_id: stored,
                    tenant_id,
                    uploader: Some(uploader),
                    file_name: name,
                    score: Some(probability),
                };
                if let Err(err) = self.reports.report_automatic_media(report).await {
                    tracing::warn!(%stored, "Failed to file automatic media report: {err}");
                }
            }
            PolicyVerdict::Unscreened => screening::postpone(&self.db, stored).await?,
        }
        Ok(())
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
        let PreparedFile::Image(image) = file.prepare().await?.file else {
            return Err(AppError::UnsupportedFile);
        };

        let policy = match screening {
            UploadScreening::Gemini => {
                scan::scan_policy_only(&self.gemini, &image.bytes, image.encoding.mime_type()).await
            }
            UploadScreening::None => PolicyVerdict::Allow,
        };
        if matches!(policy, PolicyVerdict::Block { .. }) {
            return Err(AppError::MediaBlocked);
        }

        let stored = self
            .assets
            .store_avatar(purpose, uploader, exempt_from_quota, image)
            .await?;

        self.follow_up(policy, stored.id, None, uploader, None)
            .await?;

        Ok(stored)
    }
}
