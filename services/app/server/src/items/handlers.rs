use super::{
    attachments::AttachmentDto,
    dto::*,
    service::{GetItemsFilter, ItemsService},
};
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
    error::AppResult,
    reports::service::{AttachedTo, REASON_MAX_CHARS, Reporter, ReportsService},
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    response::Response,
};

/// The group's tasks for the given filters, ordered by due date.
#[utoipa::path(
    get,
    path = "/items",
    tag = "items",
    params(ItemsQuery),
    responses((status = 200, body = ItemListDto)),
)]
pub async fn get_items(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(q): Query<ItemsQuery>,
) -> AppResult<Json<ItemListDto>> {
    let list = ItemsService::from_state(&s)
        .get_items(
            tc.tenant_id,
            tc.user.user_id,
            GetItemsFilter {
                category: q.category,
                r#type: q.r#type,
                archived: q.archived,
                subject_id: q.subject_id,
                hide_checked: q.hide_checked,
                personalized: q.personalized,
            },
            tc.is_superadmin,
        )
        .await?;

    Ok(Json(list))
}

/// How many other members completed each of the group's tasks, without names.
#[utoipa::path(
    get,
    path = "/items/completions",
    tag = "items",
    responses((status = 200, body = ItemCompletionsDto)),
)]
pub async fn get_item_completions(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<ItemCompletionsDto>> {
    Ok(Json(
        ItemsService::from_state(&s)
            .get_completions(tc.tenant_id, tc.user.user_id)
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/items/{id}",
    tag = "items",
    params(IdPath),
    responses((status = 200, body = ItemDto)),
)]
pub async fn get_item_by_id(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<Json<ItemDto>> {
    Ok(Json(
        ItemsService::from_state(&s)
            .get_item_by_id(tc.tenant_id, tc.user.user_id, id, tc.is_superadmin)
            .await?,
    ))
}

/// Refused with `DUPLICATE_ITEM` while a matching task exists for the same
/// subject and day (same type for assignments; any exam for exams), unless
/// `confirmDuplicate` is set. A written exam is refused with `EXAM_CONFLICT`
/// if it could give the same students more of them on that day than the group
/// allows, unless `confirmExamConflict` is set.
#[utoipa::path(
    post,
    path = "/items",
    tag = "items",
    request_body = CreateItemDto,
    responses((status = 201, body = CreatedDto)),
)]
pub async fn create_item(
    State(s): State<AppState>,
    tc: TenantContext,
    ValidatedJson(dto): ValidatedJson<CreateItemDto>,
) -> AppResult<(StatusCode, Json<CreatedDto>)> {
    tc.require(Permission::CreateItems)?;

    let id = ItemsService::from_state(&s)
        .create_item(tc.tenant_id, ContentActor::from_context(&tc)?, &dto)
        .await?;

    Ok((StatusCode::CREATED, Json(CreatedDto { id })))
}

#[utoipa::path(
    patch,
    path = "/items/{id}",
    tag = "items",
    params(IdPath),
    request_body = UpdateItemDto,
    responses((status = 204)),
)]
pub async fn update_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    ValidatedJson(dto): ValidatedJson<UpdateItemDto>,
) -> AppResult<StatusCode> {
    ItemsService::from_state(&s)
        .update_item(tc.tenant_id, id, ContentActor::from_context(&tc)?, &dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/items/{id}",
    tag = "items",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    ItemsService::from_state(&s)
        .delete_item(tc.tenant_id, id, ContentActor::from_context(&tc)?)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    patch,
    path = "/items/{id}/note",
    tag = "items",
    params(IdPath),
    request_body = UpdateEditorNoteDto,
    responses((status = 200, body = EditorNoteDto)),
)]
pub async fn update_item_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<UpdateEditorNoteDto>,
) -> AppResult<Json<EditorNoteDto>> {
    tc.require(Permission::ManageNotes)?;
    let note = DisplayText::parse_optional(Some(&dto.editor_note), NOTE_MAX_CHARS, "editorNote")?;

    let editor_note = ItemsService::from_state(&s)
        .update_item_note(
            tc.tenant_id,
            id,
            tc.user.user_id,
            note.as_ref(),
            tc.ai_processing.is_allowed(),
        )
        .await?;

    Ok(Json(EditorNoteDto { editor_note }))
}

#[utoipa::path(
    post,
    path = "/items/{id}/attachments",
    tag = "items",
    params(IdPath),
    request_body = AddAttachmentDto,
    responses((status = 201, body = AttachmentDto)),
)]
pub async fn add_attachment(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<AddAttachmentDto>,
) -> AppResult<(StatusCode, Json<AttachmentDto>)> {
    tc.require(Permission::CreateItems)?;

    let attachment = ItemsService::from_state(&s)
        .add_attachment(
            tc.tenant_id,
            id,
            tc.user.user_id,
            tc.is_superadmin,
            tc.ai_processing.is_allowed(),
            dto.asset_id,
        )
        .await?;

    Ok((StatusCode::CREATED, Json(attachment)))
}

#[utoipa::path(
    delete,
    path = "/items/{id}/attachments/{attachment_id}",
    tag = "items",
    params(ItemAttachmentPath),
    responses((status = 204)),
)]
pub async fn remove_attachment(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(ItemAttachmentPath { id, attachment_id }): Path<ItemAttachmentPath>,
) -> AppResult<StatusCode> {
    ItemsService::from_state(&s)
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
    path = "/items/reports",
    tag = "items",
    request_body = ReportItemDto,
    responses((status = 204)),
)]
pub async fn report_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<ReportItemDto>,
) -> AppResult<StatusCode> {
    let reason = DisplayText::parse_optional(dto.reason.as_deref(), REASON_MAX_CHARS, "reason")?;
    let reports = ReportsService::from_state(&s);
    let reporter = Reporter::from(&tc.user);

    match dto.attachment_id {
        Some(attachment_id) => {
            reports
                .report_file(
                    tc.tenant_id,
                    reporter,
                    AttachedTo::Task(dto.item_id),
                    attachment_id,
                    dto.category,
                    reason.as_ref(),
                )
                .await?;
        }
        None => {
            reports
                .report_task(
                    tc.tenant_id,
                    reporter,
                    dto.item_id,
                    dto.category,
                    reason.as_ref(),
                )
                .await?;
        }
    }

    Ok(StatusCode::NO_CONTENT)
}

/// Streams and stores a shared AI solution for a solvable assignment as NDJSON,
/// or immediately returns the existing solution if one was already generated.
#[utoipa::path(
    post,
    path = "/items/{id}/solution",
    tag = "items",
    params(IdPath),
    responses((
        status = 200,
        description = "One `SolutionStreamEvent` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = SolutionStreamEvent,
    )),
)]
pub async fn generate_item_solution(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<Response> {
    tc.ensure_not_muted()?;
    tc.ai_processing.require()?;

    ItemsService::from_state(&s)
        .stream_solution(
            tc.tenant_id,
            id,
            tc.user.user_id,
            tc.is_superadmin,
            client.ip,
        )
        .await
}
