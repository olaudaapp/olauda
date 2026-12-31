use super::{
    dto::{ReportItemDto, ReportNoteDto, ReportShareDto},
    service::{AttachedTo, REASON_MAX_CHARS, Reporter, ReportsService},
};
use crate::{
    common::{text::DisplayText, validated_json::ValidatedJson},
    error::AppResult,
    identity::extractors::{OptionalAuth, TenantContext},
    shares::{
        handlers::{SharePath, parse_token},
        service::{ShareTarget, SharesService},
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};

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
    let reports = ReportsService::from_state(&s);
    let reporter = Reporter::from(&tc.user);

    match dto.attachment_id {
        Some(attachment_id) => {
            reports
                .report_file(
                    tc.tenant_id,
                    reporter,
                    AttachedTo::Note(dto.note_id),
                    attachment_id,
                    dto.category,
                    reason.as_ref(),
                )
                .await?;
        }
        None => {
            reports
                .report_note(
                    tc.tenant_id,
                    reporter,
                    dto.note_id,
                    dto.category,
                    reason.as_ref(),
                )
                .await?;
        }
    }

    Ok(StatusCode::NO_CONTENT)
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
