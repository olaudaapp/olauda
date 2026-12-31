use super::{
    dto::*,
    import::{self, ProvisionedOutcome},
    service::ScheduleEditor,
};
use crate::{
    assets::{dto::UploadForm, image, received_file::ReceivedFile},
    common::{
        client::ClientInfo,
        group_type::GroupType,
        names::{COURSE_NAME_MAX_CHARS, DisplayName, SUBJECT_NAME_MAX_CHARS},
        path_params::{IdPath, SubjectPath},
        permission::Permission,
        school_rules::SchoolRules,
    },
    error::{AppError, AppResult},
    identity::extractors::TenantContext,
    schedule::{
        dto::{
            CourseDto, ScheduleDto, ScheduleSubDto, ScheduleSubsQuery, SubjectDto, SubstitutionDto,
            TimetablesDto,
        },
        service::ScheduleService,
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Multipart, Path, Query, State},
    http::StatusCode,
};

#[utoipa::path(
    get,
    path = "/admin/subjects",
    tag = "groups",
    responses((status = 200, body = Vec<SubjectDto>)),
)]
pub async fn get_subjects_admin(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<SubjectDto>>> {
    tc.require(Permission::EditSubjectsCourses)?;

    Ok(Json(
        ScheduleService::from_state(&s)
            .get_subjects(tc.tenant_id)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/admin/subjects",
    tag = "groups",
    request_body = CreateSubjectDto,
    responses((status = 201, body = SubjectDto)),
)]
pub async fn create_subject(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<CreateSubjectDto>,
) -> AppResult<(StatusCode, Json<SubjectDto>)> {
    tc.require(Permission::EditSubjectsCourses)?;
    let name = DisplayName::parse(&dto.name, SUBJECT_NAME_MAX_CHARS, "name")?;

    let subject = ScheduleEditor::from_state(&s)
        .create_subject(
            tc.tenant_id,
            tc.user.user_id,
            &name,
            dto.category,
            dto.is_dalton,
        )
        .await?;

    Ok((StatusCode::CREATED, Json(subject)))
}

#[utoipa::path(
    patch,
    path = "/admin/subjects/{id}",
    tag = "groups",
    params(IdPath),
    request_body = UpdateSubjectDto,
    responses((status = 204)),
)]
pub async fn update_subject(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<UpdateSubjectDto>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSubjectsCourses)?;
    let name = dto
        .name
        .as_deref()
        .map(|n| DisplayName::parse(n, SUBJECT_NAME_MAX_CHARS, "name"))
        .transpose()?;

    ScheduleEditor::from_state(&s)
        .update_subject(
            tc.tenant_id,
            tc.user.user_id,
            id,
            name.as_ref(),
            dto.category,
            dto.is_dalton,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Tasks of the subject keep its name as a hand-typed one.
#[utoipa::path(
    delete,
    path = "/admin/subjects/{id}",
    tag = "groups",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_subject(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSubjectsCourses)?;

    ScheduleEditor::from_state(&s)
        .delete_subject(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/admin/subjects/{subject_id}/courses",
    tag = "groups",
    params(SubjectPath),
    request_body = CreateCourseDto,
    responses((status = 201, body = CourseDto)),
)]
pub async fn create_course(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(SubjectPath { subject_id }): Path<SubjectPath>,
    Json(dto): Json<CreateCourseDto>,
) -> AppResult<(StatusCode, Json<CourseDto>)> {
    tc.require(Permission::EditSubjectsCourses)?;
    let name = DisplayName::parse(&dto.name, COURSE_NAME_MAX_CHARS, "name")?;

    let course = ScheduleEditor::from_state(&s)
        .create_course(
            tc.tenant_id,
            tc.user.user_id,
            subject_id,
            &name,
            dto.course_type,
        )
        .await?;

    Ok((StatusCode::CREATED, Json(course)))
}

#[utoipa::path(
    patch,
    path = "/admin/courses/{id}",
    tag = "groups",
    params(IdPath),
    request_body = UpdateCourseDto,
    responses((status = 200, body = CourseDto)),
)]
pub async fn update_course(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<UpdateCourseDto>,
) -> AppResult<Json<CourseDto>> {
    tc.require(Permission::EditSubjectsCourses)?;
    let name = DisplayName::parse(&dto.name, COURSE_NAME_MAX_CHARS, "name")?;

    Ok(Json(
        ScheduleEditor::from_state(&s)
            .update_course(tc.tenant_id, tc.user.user_id, id, &name, dto.course_type)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/courses/{id}",
    tag = "groups",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_course(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSubjectsCourses)?;

    ScheduleEditor::from_state(&s)
        .delete_course(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The whole group's schedule over time. Readable by every member, like
/// `/schedule/timetables`.
#[utoipa::path(
    get,
    path = "/admin/schedule/timetables",
    tag = "groups",
    responses((status = 200, body = TimetablesDto)),
)]
pub async fn get_timetables_admin(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<TimetablesDto>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_timetables(tc.tenant_id, None)
            .await?,
    ))
}

/// The whole timetable of today without personalization, for native apps from
/// before a schedule had a history. Readable by every member, like
/// `/schedule`.
#[utoipa::path(
    get,
    path = "/admin/schedule",
    tag = "groups",
    responses((status = 200, body = ScheduleDto)),
)]
pub async fn get_schedule_admin(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<ScheduleDto>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_schedule(tc.tenant_id, None)
            .await?,
    ))
}

/// Saves all lessons and times of a timetable at once: as a new one from a day
/// on, or as a correction of the edited one.
#[utoipa::path(
    put,
    path = "/admin/schedule",
    tag = "groups",
    request_body = ReplaceScheduleDto,
    responses((status = 200, body = SavedScheduleDto)),
)]
pub async fn replace_schedule_admin(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<ReplaceScheduleDto>,
) -> AppResult<Json<SavedScheduleDto>> {
    tc.require(Permission::EditSchedule)?;

    let timetable_id = ScheduleEditor::from_state(&s)
        .save_timetable(tc.tenant_id, tc.user.user_id, dto)
        .await?;

    Ok(Json(SavedScheduleDto { timetable_id }))
}

/// Lets a timetable start on another day. The group's first has no start.
#[utoipa::path(
    patch,
    path = "/admin/schedule/timetables/{id}",
    tag = "groups",
    params(IdPath),
    request_body = MoveTimetableDto,
    responses((status = 204)),
)]
pub async fn move_timetable(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<MoveTimetableDto>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSchedule)?;

    ScheduleEditor::from_state(&s)
        .move_timetable(tc.tenant_id, tc.user.user_id, id, dto.starts_on)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Deletes a timetable, whose days the one before it takes over. The group's
/// first stays.
#[utoipa::path(
    delete,
    path = "/admin/schedule/timetables/{id}",
    tag = "groups",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_timetable(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSchedule)?;

    ScheduleEditor::from_state(&s)
        .delete_timetable(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Saves the times and days on their own, so that setting up the schedule can
/// go on from there later. Only for a group without lessons: with them, both
/// are saved together.
#[utoipa::path(
    put,
    path = "/admin/schedule/times",
    tag = "groups",
    request_body = ScheduleTimesDto,
    responses((status = 204)),
)]
pub async fn save_schedule_times(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<ScheduleTimesDto>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSchedule)?;

    ScheduleEditor::from_state(&s)
        .save_schedule_times(tc.tenant_id, tc.user.user_id, dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Turns A and B weeks on or off from today on, or changes which weeks are
/// which.
#[utoipa::path(
    put,
    path = "/admin/schedule/ab-weeks",
    tag = "groups",
    request_body = SaveAbWeeksDto,
    responses((status = 204)),
)]
pub async fn save_ab_weeks(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<SaveAbWeeksDto>,
) -> AppResult<StatusCode> {
    tc.require(Permission::EditSchedule)?;

    ScheduleEditor::from_state(&s)
        .save_ab_weeks(tc.tenant_id, tc.user.user_id, dto.ab_weeks)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Readable by every member, like `/schedule/subs`.
#[utoipa::path(
    get,
    path = "/admin/schedule/subs",
    tag = "groups",
    params(ScheduleSubsQuery),
    responses((status = 200, body = Vec<SubstitutionDto>)),
)]
pub async fn get_schedule_subs_admin(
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
    put,
    path = "/admin/schedule/subs",
    tag = "groups",
    request_body = ScheduleSubDto,
    responses((status = 200, body = SubstitutionDto)),
)]
pub async fn save_schedule_sub(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<ScheduleSubDto>,
) -> AppResult<Json<SubstitutionDto>> {
    tc.require(Permission::ManageScheduleChanges)?;

    Ok(Json(
        ScheduleEditor::from_state(&s)
            .save_schedule_sub(tc.tenant_id, tc.user.user_id, dto)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/schedule/subs/{id}",
    tag = "groups",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_schedule_sub(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::ManageScheduleChanges)?;

    ScheduleEditor::from_state(&s)
        .delete_schedule_sub(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Reads a photo or screenshot of a timetable with `gemini-helium` at low
/// thinking, automatically sets up missing subjects and courses (when the
/// caller has permission), infers times/breaks/slots when decipherable, and
/// returns the full schedule ready for review or saving.
#[utoipa::path(
    post,
    path = "/admin/schedule/import-image",
    tag = "schedule",
    params(ImportScheduleQuery),
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 200, body = ImportedScheduleDto)),
)]
pub async fn import_schedule_image(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Query(query): Query<ImportScheduleQuery>,
    multipart: Multipart,
) -> AppResult<Json<ImportedScheduleDto>> {
    tc.require(Permission::EditSchedule)?;
    tc.ai_processing.require()?;
    let bytes = ReceivedFile::read(multipart).await?.into_bytes();

    let normalized = image::run_image_work(move || image::normalize(&bytes))
        .await
        .map_err(|e| AppError::internal(format!("Preparing schedule image failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)?;

    if !s.gemini.generation_configured() {
        return Err(AppError::gemini_not_configured());
    }

    // Rate-limit non-superadmins before calling the paid `gemini-helium` model.
    if !tc.is_superadmin
        && let Err(retry_after) = s.schedule_import_limits.check(tc.user.user_id, client.ip)
    {
        return Err(AppError::RateLimited { retry_after });
    }

    let group = sqlx::query!(
        r#"SELECT group_type AS "group_type: GroupType", dalton_enabled,
                  (now() AT TIME ZONE time_zone)::date AS "today!",
                  COALESCE(holiday_subdivision, holiday_country) AS place
           FROM groups WHERE id = $1"#,
        tc.tenant_id
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(AppError::group_not_found)?;

    let schedule_service = ScheduleService::from_state(&s);
    let (timetables, existing_subjects) = tokio::try_join!(
        schedule_service.timetables(tc.tenant_id),
        schedule_service.get_subjects(tc.tenant_id),
    )?;
    let config = &query
        .timetable_id
        .and_then(|id| timetables.find(id))
        .unwrap_or_else(|| timetables.on(group.today))
        .config;

    let raw = import::extract_raw_from_image(
        &s.gemini,
        &normalized,
        group.group_type,
        SchoolRules::at(group.place.as_deref()).course_names.levels,
        group.dalton_enabled,
        &existing_subjects,
    )
    .await?;

    let plan = import::plan_provisioning(&raw, group.group_type, &existing_subjects);

    let has_plans = !plan.new_subjects.is_empty() || !plan.courses_for_existing.is_empty();
    let (outcome, all_subjects) = if has_plans && tc.can(Permission::EditSubjectsCourses) {
        let outcome = ScheduleEditor::from_state(&s)
            .provision(tc.tenant_id, tc.user.user_id, &plan)
            .await;
        (outcome, schedule_service.get_subjects(tc.tenant_id).await?)
    } else {
        (ProvisionedOutcome::default(), existing_subjects)
    };

    let imported = import::finalize(
        &raw,
        group.dalton_enabled,
        config,
        &all_subjects,
        &plan,
        outcome,
    );

    Ok(Json(imported))
}
