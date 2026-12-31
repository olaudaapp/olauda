use super::{
    dto::{
        AnnouncementDto, AnnouncementSuggestionDto, AnnouncementSuggestionRequestDto,
        CONTENT_MAX_CHARS, CreateAnnouncementDto, MarkAnnouncementsReadDto,
    },
    service::AnnouncementService,
    suggestions,
};
use crate::{
    common::{
        client::ClientInfo, path_params::IdPath, permission::Permission, text::DisplayText,
        validated_json::ValidatedJson,
    },
    error::AppResult,
    identity::extractors::TenantContext,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};

/// The group's announcements, newest first, each with whether the member
/// read it.
#[utoipa::path(
    get,
    path = "/announcements",
    tag = "announcements",
    responses((status = 200, body = Vec<AnnouncementDto>)),
)]
pub async fn list_announcements(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<AnnouncementDto>>> {
    Ok(Json(
        AnnouncementService::from_state(&s)
            .list(tc.tenant_id, tc.user.user_id)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/announcements/read",
    tag = "announcements",
    request_body = MarkAnnouncementsReadDto,
    responses((status = 204)),
)]
pub async fn mark_announcements_read(
    State(s): State<AppState>,
    tc: TenantContext,
    ValidatedJson(dto): ValidatedJson<MarkAnnouncementsReadDto>,
) -> AppResult<StatusCode> {
    AnnouncementService::from_state(&s)
        .mark_read(tc.tenant_id, tc.user.user_id, &dto.ids)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/admin/announcements",
    tag = "announcements",
    request_body = CreateAnnouncementDto,
    responses((status = 201, body = AnnouncementDto)),
)]
pub async fn create_announcement(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<CreateAnnouncementDto>,
) -> AppResult<(StatusCode, Json<AnnouncementDto>)> {
    tc.require(Permission::ManageAnnouncements)?;
    let content = DisplayText::parse(&dto.content, CONTENT_MAX_CHARS, "content")?;

    let announcement = AnnouncementService::from_state(&s)
        .create(tc.tenant_id, tc.user.user_id, &content, dto.important)
        .await?;

    Ok((StatusCode::CREATED, Json(announcement)))
}

/// Whether an announcement would do better as a change of the schedule or as an
/// important one, asked before it is published.
#[utoipa::path(
    post,
    path = "/admin/announcements/suggestions",
    tag = "announcements",
    request_body = AnnouncementSuggestionRequestDto,
    responses((status = 200, body = AnnouncementSuggestionDto)),
)]
pub async fn suggest_announcement(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Json(dto): Json<AnnouncementSuggestionRequestDto>,
) -> AppResult<Json<AnnouncementSuggestionDto>> {
    tc.require(Permission::ManageAnnouncements)?;

    let trimmed = dto.content.trim();
    // Suggestions are advisory: where Google Gemini may not process what
    // the member writes, there are none, and the announcement is published as written.
    if !tc.ai_processing.is_allowed() || trimmed.chars().count() > CONTENT_MAX_CHARS {
        return Ok(Json(AnnouncementSuggestionDto::default()));
    }

    Ok(Json(
        suggestions::suggest(&s, &tc, client.ip, trimmed, dto.important).await,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/announcements/{id}",
    tag = "announcements",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_announcement(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::ManageAnnouncements)?;

    AnnouncementService::from_state(&s)
        .delete(tc.tenant_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
