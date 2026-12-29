use super::{
    calendar_feed::{CalendarFeedService, FeedToken},
    dto::{
        CalendarFeedDto, ImportScheduleQuery, ImportedScheduleDto, SaveShortDaysDto, ScheduleDto,
        ScheduleSubsQuery, ShortDaysDto, SubjectDto, SubstitutionDto, TimetablesDto,
    },
    import,
    service::ScheduleService,
};
use crate::{
    assets::{dto::UploadForm, image, service::ReceivedFile},
    common::{
        client::ClientInfo, extractors::TenantContext, group_type::GroupType, path_params::IdPath,
        permission::Permission,
    },
    error::{AppError, AppResult, ErrorCode},
    group::admin::service::GroupAdminService,
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Multipart, Path, Query, State},
    http::{HeaderValue, StatusCode, header},
    response::IntoResponse,
};

/// Calendar apps poll on their own schedule; a short cache spares the server
/// apps that fetch in bursts without keeping a change away for long.
const CALENDAR_CACHE_CONTROL: &str = "private, max-age=900";

/// The schedule over time as the member sees it: each day has the lessons and
/// times of the timetable in effect on it.
#[utoipa::path(
    get,
    path = "/schedule/timetables",
    tag = "schedule",
    responses((status = 200, body = TimetablesDto)),
)]
pub async fn get_timetables(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<TimetablesDto>> {
    Ok(Json(
        ScheduleService::from_state(&s)
            .get_timetables(tc.tenant_id, Some(tc.user.user_id))
            .await?,
    ))
}

/// The timetable of today as the member sees it, for native apps from before a
/// schedule had a history.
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

/// Gives a day or run of days the shorter times of their timetable.
#[utoipa::path(
    post,
    path = "/admin/schedule/short-days",
    tag = "schedule",
    request_body = SaveShortDaysDto,
    responses((status = 201, body = ShortDaysDto)),
)]
pub async fn add_short_days(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<SaveShortDaysDto>,
) -> AppResult<(StatusCode, Json<ShortDaysDto>)> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    let days = ScheduleService::from_state(&s)
        .add_short_days(tc.tenant_id, tc.user.user_id, &dto)
        .await?;

    Ok((StatusCode::CREATED, Json(days)))
}

#[utoipa::path(
    put,
    path = "/admin/schedule/short-days/{id}",
    tag = "schedule",
    params(IdPath),
    request_body = SaveShortDaysDto,
    responses((status = 204)),
)]
pub async fn update_short_days(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<SaveShortDaysDto>,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    ScheduleService::from_state(&s)
        .update_short_days(tc.tenant_id, tc.user.user_id, id, &dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/schedule/short-days/{id}",
    tag = "schedule",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_short_days(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    ScheduleService::from_state(&s)
        .delete_short_days(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The member's calendar feed of the schedule, if they have one.
#[utoipa::path(
    get,
    path = "/schedule/calendar-feed",
    tag = "schedule",
    responses((status = 200, body = CalendarFeedDto)),
)]
pub async fn get_calendar_feed(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<CalendarFeedDto>> {
    Ok(Json(
        CalendarFeedService::from_state(&s)
            .get(tc.tenant_id, tc.user.user_id)
            .await?,
    ))
}

/// Gives the member a new link to their calendar feed; a link given before
/// stops working.
#[utoipa::path(
    put,
    path = "/schedule/calendar-feed",
    tag = "schedule",
    responses((status = 200, body = CalendarFeedDto)),
)]
pub async fn renew_calendar_feed(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<CalendarFeedDto>> {
    Ok(Json(
        CalendarFeedService::from_state(&s)
            .renew(tc.tenant_id, tc.user.user_id)
            .await?,
    ))
}

/// Ends the member's calendar feed; subscribed calendars stop updating.
#[utoipa::path(
    delete,
    path = "/schedule/calendar-feed",
    tag = "schedule",
    responses((status = 204)),
)]
pub async fn remove_calendar_feed(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<StatusCode> {
    CalendarFeedService::from_state(&s)
        .remove(tc.tenant_id, tc.user.user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// A member's schedule as an iCalendar file, fetched by calendar apps
/// without signing in: the secret in the path is the credential.
#[utoipa::path(
    get,
    path = "/calendar/{file}",
    tag = "schedule",
    params(("file" = String, Path, description = "The feed's secret followed by `.ics`.")),
    responses((status = 200, body = String, content_type = "text/calendar")),
)]
pub async fn get_calendar_file(
    State(s): State<AppState>,
    Path(file): Path<String>,
) -> AppResult<impl IntoResponse> {
    let token = FeedToken::from_file_name(&file)?;
    let calendar = CalendarFeedService::from_state(&s)
        .render(&s, &token)
        .await?;
    Ok((
        [
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static("text/calendar; charset=utf-8"),
            ),
            (
                header::CACHE_CONTROL,
                HeaderValue::from_static(CALENDAR_CACHE_CONTROL),
            ),
        ],
        calendar,
    ))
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
    require_permission!(tc, Permission::EditSchedule);
    tc.ai_processing.require()?;
    let bytes = ReceivedFile::read(multipart).await?.into_bytes();

    let normalized = image::run_image_work(move || image::normalize(&bytes))
        .await
        .map_err(|e| AppError::internal(format!("Preparing schedule image failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)?;

    if !s.gemini.generation_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    // Rate-limit non-superadmins before calling the paid `gemini-helium` model.
    if !tc.is_superadmin
        && let Err(retry_after) = s.schedule_import_limits.check(tc.user.user_id, client.ip)
    {
        return Err(AppError::RateLimited { retry_after });
    }

    let group = sqlx::query!(
        r#"SELECT group_type AS "group_type: GroupType", dalton_enabled,
                  (now() AT TIME ZONE time_zone)::date AS "today!"
           FROM groups WHERE id = $1"#,
        tc.tenant_id
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(|| AppError::not_found("Group not found."))?;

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
        group.dalton_enabled,
        config,
        &existing_subjects,
    )
    .await?;

    let plan = import::plan_provisioning(
        &raw,
        group.group_type,
        group.dalton_enabled,
        &existing_subjects,
    );

    let mut created_subjects = Vec::new();
    let mut created_courses = 0usize;

    let all_subjects = if tc.can(Permission::EditSubjectsCourses)
        && (!plan.new_subjects.is_empty() || !plan.courses_for_existing.is_empty())
    {
        let admin_service = GroupAdminService::from_state(&s);

        for planned_subject in &plan.new_subjects {
            match admin_service
                .create_subject(
                    tc.tenant_id,
                    tc.user.user_id,
                    &planned_subject.name,
                    Some(planned_subject.category),
                    planned_subject.is_dalton,
                )
                .await
            {
                Ok(subject) => {
                    created_subjects.push(subject.name.clone());
                    for course in &planned_subject.courses {
                        match admin_service
                            .create_course(
                                tc.tenant_id,
                                tc.user.user_id,
                                subject.id,
                                &course.name,
                                course.course_type,
                            )
                            .await
                        {
                            Ok(_) => created_courses += 1,
                            Err(AppError::NameTaken(_)) => {}
                            Err(err) => {
                                tracing::warn!("Skipping imported course: {err}");
                            }
                        }
                    }
                }
                Err(AppError::NameTaken(_)) => {}
                Err(err) => {
                    tracing::warn!("Skipping imported subject: {err}");
                }
            }
        }

        for planned_course in &plan.courses_for_existing {
            match admin_service
                .create_course(
                    tc.tenant_id,
                    tc.user.user_id,
                    planned_course.subject_id,
                    &planned_course.name,
                    planned_course.course_type,
                )
                .await
            {
                Ok(_) => created_courses += 1,
                Err(AppError::NameTaken(_)) => {}
                Err(err) => {
                    tracing::warn!("Skipping imported course for existing subject: {err}");
                }
            }
        }

        Some(schedule_service.get_subjects(tc.tenant_id).await?)
    } else {
        None
    };
    let all_subjects = all_subjects.as_deref().unwrap_or(&existing_subjects);

    let imported = import::finalize(
        raw,
        group.dalton_enabled,
        config,
        &existing_subjects,
        all_subjects,
        &plan,
        import::ProvisionedOutcome {
            created_subjects,
            created_courses,
        },
    );

    Ok(Json(imported))
}
