use super::{
    calendar_feed::{CalendarFeedService, FeedToken},
    dto::{
        CalendarFeedDto, SaveShortDaysDto, ScheduleDto, ScheduleSubsQuery, ShortDaysDto,
        SubjectDto, SubstitutionDto, TimetablesDto,
    },
    service::ScheduleService,
};
use crate::{
    common::{path_params::IdPath, permission::Permission},
    error::AppResult,
    identity::extractors::TenantContext,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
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
    tc.require(Permission::ManageScheduleChanges)?;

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
    tc.require(Permission::ManageScheduleChanges)?;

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
    tc.require(Permission::ManageScheduleChanges)?;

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
