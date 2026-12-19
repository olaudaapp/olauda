use super::{draft::NoteDrafts, dto::*, service::NotesService};
use crate::{
    common::{
        client::ClientInfo,
        content_actor::ContentActor,
        created::CreatedDto,
        extractors::{TenantContext, ValidatedJson},
        path_params::{IdPath, ItemAttachmentPath},
        permission::Permission,
        text::DisplayText,
    },
    error::{AppError, AppResult},
    items::attachments::AttachmentDto,
    reports::service::{REASON_MAX_CHARS, ReportsService},
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};

/// The group's notes, the latest lesson first.
#[utoipa::path(
    get,
    path = "/notes",
    tag = "notes",
    params(NotesQuery),
    responses((status = 200, body = NoteListDto)),
)]
pub async fn get_notes(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(q): Query<NotesQuery>,
) -> AppResult<Json<NoteListDto>> {
    Ok(Json(
        NotesService::from_state(&s)
            .get_notes(tc.tenant_id, tc.user.user_id, q.personalized)
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/notes/{id}",
    tag = "notes",
    params(IdPath),
    responses((status = 200, body = NoteDto)),
)]
pub async fn get_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<Json<NoteDto>> {
    Ok(Json(
        NotesService::from_state(&s)
            .get_note(tc.tenant_id, tc.user.user_id, id, tc.is_superadmin)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/notes",
    tag = "notes",
    request_body = CreateNoteDto,
    responses((status = 201, body = CreatedDto)),
)]
pub async fn create_note(
    State(s): State<AppState>,
    tc: TenantContext,
    ValidatedJson(dto): ValidatedJson<CreateNoteDto>,
) -> AppResult<(StatusCode, Json<CreatedDto>)> {
    require_permission!(tc, Permission::CreateNotes);

    let id = NotesService::from_state(&s)
        .create_note(tc.tenant_id, ContentActor::from_context(&tc)?, &dto)
        .await?;

    Ok((StatusCode::CREATED, Json(CreatedDto { id })))
}

/// Reads uploads of the member that are not attached yet and drafts a new
/// note from them, for the member to check before creating it.
#[utoipa::path(
    post,
    path = "/notes/draft",
    tag = "notes",
    request_body = DraftNoteDto,
    responses((status = 200, body = NoteDraftDto)),
)]
pub async fn draft_note(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<DraftNoteDto>,
) -> AppResult<Json<NoteDraftDto>> {
    require_permission!(tc, Permission::CreateNotes);
    tc.ensure_not_muted()?;
    tc.require_ai_processing()?;

    let drafts = NoteDrafts::from_state(&s);
    drafts.ensure_available()?;
    // Every draft is a paid generation, so non-superadmins are capped first.
    if !tc.is_superadmin
        && let Err(retry_after) = s.note_draft_limits.check(tc.user.user_id, client.ip)
    {
        return Err(AppError::RateLimited { retry_after });
    }

    Ok(Json(
        drafts
            .draft(tc.tenant_id, tc.user.user_id, &dto.attachment_ids)
            .await?,
    ))
}

#[utoipa::path(
    patch,
    path = "/notes/{id}",
    tag = "notes",
    params(IdPath),
    request_body = UpdateNoteDto,
    responses((status = 204)),
)]
pub async fn update_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    ValidatedJson(dto): ValidatedJson<UpdateNoteDto>,
) -> AppResult<StatusCode> {
    NotesService::from_state(&s)
        .update_note(tc.tenant_id, id, ContentActor::from_context(&tc)?, &dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/notes/{id}",
    tag = "notes",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    NotesService::from_state(&s)
        .delete_note(tc.tenant_id, id, ContentActor::from_context(&tc)?)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Any member who may create notes can add files to any note, so classmates
/// complete each other's notes with their own photos of the board.
#[utoipa::path(
    post,
    path = "/notes/{id}/attachments",
    tag = "notes",
    params(IdPath),
    request_body = AddNoteAttachmentDto,
    responses((status = 201, body = AttachmentDto)),
)]
pub async fn add_note_attachment(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<AddNoteAttachmentDto>,
) -> AppResult<(StatusCode, Json<AttachmentDto>)> {
    require_permission!(tc, Permission::CreateNotes);

    let attachment = NotesService::from_state(&s)
        .add_attachment(
            tc.tenant_id,
            id,
            tc.user.user_id,
            tc.is_superadmin,
            dto.asset_id,
        )
        .await?;

    Ok((StatusCode::CREATED, Json(attachment)))
}

#[utoipa::path(
    delete,
    path = "/notes/{id}/attachments/{attachment_id}",
    tag = "notes",
    params(ItemAttachmentPath),
    responses((status = 204)),
)]
pub async fn remove_note_attachment(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(ItemAttachmentPath { id, attachment_id }): Path<ItemAttachmentPath>,
) -> AppResult<StatusCode> {
    NotesService::from_state(&s)
        .remove_attachment(
            tc.tenant_id,
            id,
            ContentActor::from_context(&tc)?,
            attachment_id,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/notes/reports",
    tag = "notes",
    request_body = ReportNoteDto,
    responses((status = 204)),
)]
pub async fn report_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<ReportNoteDto>,
) -> AppResult<StatusCode> {
    let reason = DisplayText::parse_optional(dto.reason.as_deref(), REASON_MAX_CHARS, "reason")?;

    ReportsService::from_state(&s)
        .report_note(
            tc.tenant_id,
            tc.user.user_id,
            &tc.user.email,
            dto.note_id,
            dto.category,
            reason.as_ref(),
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
