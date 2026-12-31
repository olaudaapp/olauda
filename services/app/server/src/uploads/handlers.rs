use super::{
    draft::{FileDrafts, MAX_DRAFT_FILES},
    dto::{
        DraftUploadForm, FileDraftKind, FileDraftUploadDto, TaskAttachmentQuotaDto, UploadLimitsDto,
    },
    selection::read_selection,
    service::UploadService,
};
use crate::{
    assets::{
        dto::{AvatarUploadDto, UploadDto, UploadForm},
        file_kind::MAX_UPLOAD_BYTES,
        image::MAX_DIMENSION,
        received_file::ReceivedFile,
        service::{AssetPurpose, AssetService},
    },
    common::{
        ai_processing::UploadScreening, client::ClientInfo, path_params::IdPath,
        permission::Permission,
    },
    error::{AppError, AppResult},
    identity::{
        extractors::{AuthUser, TenantContext},
        standing::is_superadmin,
    },
    items::category::ItemCategory,
    notes::attachments::NOTE_ATTACHMENT_QUOTA,
    state::AppState,
    user::service::ai_processing_allowed,
};
use axum::{
    Json,
    extract::{Multipart, Path, State},
    http::StatusCode,
};
use uuid::Uuid;

/// Stores a file for a task or note; it is attached by sending its id along
/// with the task or note or to its attachments.
#[utoipa::path(
    post,
    path = "/items/uploads",
    tag = "uploads",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = UploadDto)),
)]
pub async fn upload_attachment(
    State(s): State<AppState>,
    tc: TenantContext,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<UploadDto>)> {
    tc.require_any(&[Permission::CreateItems, Permission::CreateNotes])?;
    let screening = tc.ai_processing.upload_screening()?;
    let file = ReceivedFile::read(multipart).await?;

    let uploads = UploadService::from_state(&s);
    let upload = match screening {
        UploadScreening::Gemini => {
            uploads
                .upload_attachment(tc.tenant_id, tc.user.user_id, tc.is_superadmin, file)
                .await?
        }
        UploadScreening::None => {
            uploads
                .upload_attachment_unscreened(tc.user.user_id, tc.is_superadmin, file)
                .await?
        }
    };

    Ok((StatusCode::CREATED, Json(upload)))
}

/// Stores a selection of files for a task or note and drafts it from them,
/// for the member to check before creating it.
#[utoipa::path(
    post,
    path = "/uploads/draft",
    tag = "uploads",
    request_body(content = DraftUploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = FileDraftUploadDto)),
)]
pub async fn draft_upload(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<FileDraftUploadDto>)> {
    tc.require_any(&[Permission::CreateItems, Permission::CreateNotes])?;
    // Google Gemini reads and screens every file of the selection.
    tc.ai_processing.require()?;

    let drafts = FileDrafts::from_state(&s);
    drafts.ensure_available()?;
    // Every draft is a paid generation, so non-superadmins are capped before
    // their files are even read.
    if !tc.is_superadmin
        && let Err(retry_after) = s.file_draft_limits.check(tc.user.user_id, client.ip)
    {
        return Err(AppError::RateLimited { retry_after });
    }
    let (files, today, kind) = read_selection(multipart, MAX_DRAFT_FILES).await?;

    tc.require(match kind {
        FileDraftKind::Note => Permission::CreateNotes,
        FileDraftKind::Assignment | FileDraftKind::Exam => Permission::CreateItems,
    })?;
    let drafted = drafts
        .draft_upload(
            tc.tenant_id,
            tc.user.user_id,
            tc.is_superadmin,
            files,
            today,
            kind,
        )
        .await?;
    Ok((StatusCode::CREATED, Json(drafted)))
}

/// Restores an auto-rotated attachment image to the orientation it was
/// uploaded in.
#[utoipa::path(
    post,
    path = "/items/uploads/{id}/revert-rotation",
    tag = "uploads",
    params(IdPath),
    responses((status = 200, body = UploadDto)),
)]
pub async fn revert_attachment_rotation(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<Json<UploadDto>> {
    tc.require_any(&[Permission::CreateItems, Permission::CreateNotes])?;

    let upload = AssetService::from_state(&s)
        .revert_rotation(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(Json(upload))
}

/// A new group's picture is uploaded before the group exists, so it needs no
/// group membership.
#[utoipa::path(
    post,
    path = "/uploads/group-avatar",
    tag = "uploads",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = AvatarUploadDto)),
)]
pub async fn upload_group_avatar(
    State(s): State<AppState>,
    user: AuthUser,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<AvatarUploadDto>)> {
    let upload =
        upload_screened_avatar(&s, AssetPurpose::GroupAvatar, user.user_id, multipart).await?;

    Ok((StatusCode::CREATED, Json(upload)))
}

/// Stores a picture for the caller; it is set by sending its id along with
/// their profile.
#[utoipa::path(
    post,
    path = "/uploads/user-avatar",
    tag = "uploads",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = AvatarUploadDto)),
)]
pub async fn upload_user_avatar(
    State(s): State<AppState>,
    user: AuthUser,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<AvatarUploadDto>)> {
    let upload =
        upload_screened_avatar(&s, AssetPurpose::UserAvatar, user.user_id, multipart).await?;

    Ok((StatusCode::CREATED, Json(upload)))
}

/// Stores a picture no group's settings apply to, so Google Gemini always
/// screens it first, which the uploader has to allow.
async fn upload_screened_avatar(
    s: &AppState,
    purpose: AssetPurpose,
    uploader: Uuid,
    multipart: Multipart,
) -> AppResult<AvatarUploadDto> {
    if !ai_processing_allowed(&s.db, uploader).await? {
        return Err(AppError::AiProcessingNotAllowed);
    }
    let file = ReceivedFile::read(multipart).await?;

    let exempt_from_quota = is_superadmin(&s.db, uploader).await?;
    UploadService::from_state(s)
        .upload_avatar(
            purpose,
            uploader,
            exempt_from_quota,
            file,
            UploadScreening::Gemini,
        )
        .await
}

/// Stores a new picture for an existing group, whose settings decide whether
/// it is screened; it is set by sending its id along with the group's settings.
#[utoipa::path(
    post,
    path = "/uploads/avatar",
    tag = "uploads",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = AvatarUploadDto)),
)]
pub async fn replace_group_avatar(
    State(s): State<AppState>,
    tc: TenantContext,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<AvatarUploadDto>)> {
    tc.require(Permission::EditGroupProfile)?;
    let screening = tc.ai_processing.upload_screening()?;
    let file = ReceivedFile::read(multipart).await?;

    let upload = UploadService::from_state(&s)
        .upload_avatar(
            AssetPurpose::GroupAvatar,
            tc.user.user_id,
            tc.is_superadmin,
            file,
            screening,
        )
        .await?;

    Ok((StatusCode::CREATED, Json(upload)))
}

#[utoipa::path(
    get,
    path = "/uploads/limits",
    tag = "uploads",
    responses((status = 200, body = UploadLimitsDto)),
)]
pub async fn upload_limits(_user: AuthUser) -> Json<UploadLimitsDto> {
    Json(UploadLimitsDto {
        max_file_bytes: MAX_UPLOAD_BYTES as u64,
        max_image_dimension: MAX_DIMENSION,
        attachments_per_task: ItemCategory::ALL
            .into_iter()
            .map(|category| TaskAttachmentQuotaDto {
                category,
                quota: category.attachment_quota(),
            })
            .collect(),
        attachments_per_note: NOTE_ATTACHMENT_QUOTA,
    })
}
