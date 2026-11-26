use super::{
    dto::{GroupAvatarUploadDto, TaskAttachmentQuotaDto, UploadDto, UploadForm, UploadLimitsDto},
    file_kind::MAX_UPLOAD_BYTES,
    image::MAX_DIMENSION,
    service::{AssetService, ReceivedFile},
};
use crate::{
    common::{
        extractors::{AuthUser, TenantContext},
        permission::Permission,
    },
    error::AppResult,
    items::category::ItemCategory,
    notes::attachments::NOTE_ATTACHMENT_QUOTA,
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Multipart, State},
    http::StatusCode,
};

/// Stores a file for a task; it is attached by sending its id along with the
/// task or to the task's attachments.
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
    require_permission!(tc, Permission::AttachFiles);
    let file = ReceivedFile::read(multipart).await?;

    let upload = AssetService::from_state(&s)
        .upload_attachment(tc.user.user_id, file)
        .await?;

    Ok((StatusCode::CREATED, Json(upload)))
}

/// A new group's picture is uploaded before the group exists, so this is the
/// one upload that needs no group membership.
#[utoipa::path(
    post,
    path = "/uploads/group-avatar",
    tag = "uploads",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 201, body = GroupAvatarUploadDto)),
)]
pub async fn upload_group_avatar(
    State(s): State<AppState>,
    user: AuthUser,
    multipart: Multipart,
) -> AppResult<(StatusCode, Json<GroupAvatarUploadDto>)> {
    let file = ReceivedFile::read(multipart).await?;

    let upload = AssetService::from_state(&s)
        .upload_group_avatar(user.user_id, file)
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
