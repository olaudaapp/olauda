use super::{
    dto::*,
    service::{ShareTarget, SharesService, share_not_found},
};
use crate::{
    common::{
        extractors::{OptionalAuth, TenantContext, ValidatedJson},
        link_token::LinkToken,
        path_params::IdPath,
        permission::Permission,
        text::DisplayText,
    },
    error::AppResult,
    reports::service::{REASON_MAX_CHARS, Reporter, ReportsService},
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::Html,
};
use serde::Deserialize;
use utoipa::IntoParams;

fn parse_token(raw: &str) -> AppResult<LinkToken> {
    raw.parse().map_err(|_| share_not_found())
}

/// Named, because the path of a group's route holds the group's id as well.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct SharePath {
    pub token: String,
}

/// Opens a link that shows the task to anyone who has it, for a week.
#[utoipa::path(
    post,
    path = "/items/{id}/shares",
    tag = "shares",
    params(IdPath),
    request_body = CreateShareDto,
    responses((status = 201)),
)]
pub async fn share_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<CreateShareDto>,
) -> AppResult<StatusCode> {
    share(&s, &tc, ShareTarget::Task(id), &dto.token).await
}

/// Opens a link that shows the note to anyone who has it, for a week.
#[utoipa::path(
    post,
    path = "/notes/{id}/shares",
    tag = "shares",
    params(IdPath),
    request_body = CreateShareDto,
    responses((status = 201)),
)]
pub async fn share_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<CreateShareDto>,
) -> AppResult<StatusCode> {
    share(&s, &tc, ShareTarget::Note(id), &dto.token).await
}

async fn share(
    s: &AppState,
    tc: &TenantContext,
    target: ShareTarget,
    token: &LinkToken,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ShareOutside);

    SharesService::from_state(s)
        .create(tc.tenant_id, tc.user.user_id, target, token)
        .await?;

    Ok(StatusCode::CREATED)
}

/// The tasks and notes whose links the caller may end.
#[utoipa::path(
    get,
    path = "/shares",
    tag = "shares",
    responses((status = 200, body = ShareListDto)),
)]
pub async fn get_shares(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<ShareListDto>> {
    Ok(Json(
        SharesService::from_state(&s)
            .list_endable(tc.tenant_id, tc.user.user_id, may_end_all(&tc))
            .await?,
    ))
}

/// Ends the links to the task: all of them for whoever may delete it, and
/// everyone else's own.
#[utoipa::path(
    delete,
    path = "/items/{id}/shares",
    tag = "shares",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn stop_sharing_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    stop_sharing(&s, &tc, ShareTarget::Task(id)).await
}

/// Ends the links to the note like those to a task.
#[utoipa::path(
    delete,
    path = "/notes/{id}/shares",
    tag = "shares",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn stop_sharing_note(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    stop_sharing(&s, &tc, ShareTarget::Note(id)).await
}

async fn stop_sharing(
    s: &AppState,
    tc: &TenantContext,
    target: ShareTarget,
) -> AppResult<StatusCode> {
    SharesService::from_state(s)
        .end(tc.tenant_id, tc.user.user_id, may_end_all(tc), target)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

fn may_end_all(tc: &TenantContext) -> bool {
    tc.can(Permission::DeleteOtherContent)
}

/// Takes back a link the caller made but then sent to nobody.
#[utoipa::path(
    delete,
    path = "/shares/{token}",
    tag = "shares",
    params(SharePath),
    responses((status = 204)),
)]
pub async fn withdraw_share(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(SharePath { token }): Path<SharePath>,
) -> AppResult<StatusCode> {
    SharesService::from_state(&s)
        .withdraw(tc.tenant_id, tc.user.user_id, &parse_token(&token)?)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// What a share link shows. Holding the link is all it takes.
#[utoipa::path(
    get,
    path = "/shares/{token}",
    tag = "shares",
    params(SharePath),
    responses((status = 200, body = ShareDto)),
)]
pub async fn get_share(
    State(s): State<AppState>,
    Path(SharePath { token }): Path<SharePath>,
) -> AppResult<Json<ShareDto>> {
    Ok(Json(
        SharesService::from_state(&s)
            .get(&parse_token(&token)?)
            .await?,
    ))
}

/// The tags messengers build a share link's preview from, for the head of the
/// link's page.
#[utoipa::path(
    get,
    path = "/shares/{token}/link-preview",
    tag = "shares",
    params(SharePath),
    responses((status = 200, body = String, content_type = "text/html")),
)]
pub async fn get_share_link_preview(
    State(s): State<AppState>,
    Path(SharePath { token }): Path<SharePath>,
) -> AppResult<Html<String>> {
    let preview = SharesService::from_state(&s)
        .link_preview(&parse_token(&token)?)
        .await?;

    Ok(Html(preview.to_html(&s.config.app_origin)))
}

/// Reports what the link shows to the superadmins, with or without an
/// account: whoever can see content must be able to report it.
#[utoipa::path(
    post,
    path = "/shares/{token}/reports",
    tag = "shares",
    params(SharePath),
    request_body = ReportShareDto,
    responses((status = 204)),
)]
pub async fn report_share(
    State(s): State<AppState>,
    OptionalAuth(user): OptionalAuth,
    Path(SharePath { token }): Path<SharePath>,
    ValidatedJson(dto): ValidatedJson<ReportShareDto>,
) -> AppResult<StatusCode> {
    let share = SharesService::from_state(&s)
        .require_open(&parse_token(&token)?)
        .await?;
    let reason = DisplayText::parse_optional(dto.reason.as_deref(), REASON_MAX_CHARS, "reason")?;
    let reporter = match &user {
        Some(user) => Reporter::from(user),
        None => Reporter::Visitor {
            email: dto.email.as_deref(),
        },
    };

    let reports = ReportsService::from_state(&s);
    match share.target {
        ShareTarget::Task(id) => {
            reports
                .report_task(share.group_id, reporter, id, dto.category, reason.as_ref())
                .await?;
        }
        ShareTarget::Note(id) => {
            reports
                .report_note(share.group_id, reporter, id, dto.category, reason.as_ref())
                .await?;
        }
    }

    Ok(StatusCode::NO_CONTENT)
}
