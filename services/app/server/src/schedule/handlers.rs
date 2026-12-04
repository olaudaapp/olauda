use super::{
    dto::{ImportedScheduleDto, ScheduleDto, ScheduleSubsQuery, SubjectDto, SubstitutionDto},
    import,
    service::ScheduleService,
};
use crate::{
    assets::{dto::UploadForm, image, service::ReceivedFile},
    common::{extractors::TenantContext, group_type::GroupType, permission::Permission},
    error::{AppError, AppResult},
    group::dto::ScheduleConfigDto,
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Multipart, Query, State},
};

/// The timetable as the member sees it.
#[utoipa::path(
    get,
    path = "/schedule",
    tag = "schedule",
    responses((status = 200, body = ScheduleDto)),
)]
pub async fn get_schedule(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<ScheduleDto>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_schedule(tc.tenant_id, Some(tc.user.user_id))
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/schedule/subs",
    tag = "schedule",
    params(ScheduleSubsQuery),
    responses((status = 200, body = Vec<SubstitutionDto>)),
)]
pub async fn get_subs(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(weeks): Query<ScheduleSubsQuery>,
) -> AppResult<Json<Vec<SubstitutionDto>>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_subs(tc.tenant_id, weeks)
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/schedule/subjects",
    tag = "schedule",
    responses((status = 200, body = Vec<SubjectDto>)),
)]
pub async fn get_subjects(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<SubjectDto>>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_subjects(tc.tenant_id)
            .await?,
    ))
}

/// Reads a photo or screenshot of a timetable with `gemini-4-hydrogen` and
/// returns matched lessons ready for review in the schedule editor.
#[utoipa::path(
    post,
    path = "/admin/schedule/import-image",
    tag = "schedule",
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 200, body = ImportedScheduleDto)),
)]
pub async fn import_schedule_image(
    State(s): State<AppState>,
    tc: TenantContext,
    multipart: Multipart,
) -> AppResult<Json<ImportedScheduleDto>> {
    require_permission!(tc, Permission::EditSchedule);
    let bytes = ReceivedFile::read(multipart).await?.into_bytes();

    let normalized = tokio::task::spawn_blocking(move || image::normalize(&bytes))
        .await
        .map_err(|e| AppError::internal(format!("Preparing schedule image failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)?;

    let group = sqlx::query!(
        r#"SELECT group_type AS "group_type: GroupType", dalton_enabled, schedule_config
           FROM groups WHERE id = $1"#,
        tc.tenant_id
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(|| AppError::not_found("Group not found."))?;

    let config = ScheduleConfigDto::from_stored(group.schedule_config);
    let subjects = ScheduleService::from_state(&s)
        .get_subjects(tc.tenant_id)
        .await?;

    let imported = import::extract_from_image(
        &s.gemini,
        &normalized,
        group.group_type,
        group.dalton_enabled,
        config.total_slots,
        &subjects,
    )
    .await?;

    Ok(Json(imported))
}
