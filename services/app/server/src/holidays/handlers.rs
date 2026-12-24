use super::{
    dto::{
        DayOffDto, DaysOffDto, DetectedHolidayRegionDto, HolidayAreasDto, HolidayCountryDto,
        HolidayDto, HolidaysQuery, SaveDayOffDto, SetHolidayDto,
    },
    service::HolidayService,
};
use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthUser, TenantContext},
        path_params::IdPath,
        permission::Permission,
    },
    error::{AppError, AppResult},
    require_permission,
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::{Datelike, Utc};

/// How far from this year holidays can be asked for, which bounds how many
/// years the server keeps cached.
pub const HOLIDAY_YEARS_AROUND_NOW: i32 = 2;

/// The countries OpenHolidays knows holidays for.
#[utoipa::path(
    get,
    path = "/holidays/countries",
    tag = "holidays",
    responses((status = 200, body = Vec<HolidayCountryDto>)),
)]
pub async fn get_countries(
    State(s): State<AppState>,
    _user: AuthUser,
) -> AppResult<Json<Vec<HolidayCountryDto>>> {
    Ok(Json(HolidayService::from_state(&s).countries().await?))
}

/// What a country's holidays can be narrowed down to.
#[utoipa::path(
    get,
    path = "/holidays/countries/{country}/areas",
    tag = "holidays",
    params(("country" = String, Path, description = "ISO 3166-1 alpha-2")),
    responses((status = 200, body = HolidayAreasDto)),
)]
pub async fn get_areas(
    State(s): State<AppState>,
    _user: AuthUser,
    Path(country): Path<String>,
) -> AppResult<Json<HolidayAreasDto>> {
    Ok(Json(HolidayService::from_state(&s).areas(&country).await?))
}

/// Best-effort holiday region inferred from the caller's IP address.
#[utoipa::path(
    get,
    path = "/holidays/detected-region",
    tag = "holidays",
    responses((status = 200, body = DetectedHolidayRegionDto)),
)]
pub async fn detect_region(
    State(s): State<AppState>,
    _user: AuthUser,
    client: ClientInfo,
) -> AppResult<Json<DetectedHolidayRegionDto>> {
    Ok(Json(
        HolidayService::from_state(&s)
            .detect_region(client.ip)
            .await,
    ))
}

/// The group's days off: the public and school holidays where its school is,
/// without those it turned off, and the ones it added.
#[utoipa::path(
    get,
    path = "/schedule/holidays",
    tag = "holidays",
    params(HolidaysQuery),
    responses((status = 200, body = Vec<HolidayDto>)),
)]
pub async fn get_group_holidays(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(query): Query<HolidaysQuery>,
) -> AppResult<Json<Vec<HolidayDto>>> {
    if (query.year - Utc::now().year()).abs() > HOLIDAY_YEARS_AROUND_NOW {
        return Err(AppError::bad_request(
            "No holidays are known for this year.",
        ));
    }

    Ok(Json(
        HolidayService::from_state(&s)
            .group_holidays(tc.tenant_id, query.year)
            .await?,
    ))
}

/// What the group's days off are made of. Readable by every member, like
/// `/schedule/holidays`.
#[utoipa::path(
    get,
    path = "/admin/schedule/days-off",
    tag = "holidays",
    responses((status = 200, body = DaysOffDto)),
)]
pub async fn get_days_off(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<DaysOffDto>> {
    Ok(Json(
        HolidayService::from_state(&s)
            .days_off(tc.tenant_id)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/admin/schedule/days-off",
    tag = "holidays",
    request_body = SaveDayOffDto,
    responses((status = 201, body = DayOffDto)),
)]
pub async fn add_day_off(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<SaveDayOffDto>,
) -> AppResult<(StatusCode, Json<DayOffDto>)> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    let day_off = HolidayService::from_state(&s)
        .add_day_off(tc.tenant_id, tc.user.user_id, &dto)
        .await?;

    Ok((StatusCode::CREATED, Json(day_off)))
}

#[utoipa::path(
    put,
    path = "/admin/schedule/days-off/{id}",
    tag = "holidays",
    params(IdPath),
    request_body = SaveDayOffDto,
    responses((status = 204)),
)]
pub async fn update_day_off(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
    Json(dto): Json<SaveDayOffDto>,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    HolidayService::from_state(&s)
        .update_day_off(tc.tenant_id, tc.user.user_id, id, &dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/schedule/days-off/{id}",
    tag = "holidays",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn delete_day_off(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    HolidayService::from_state(&s)
        .delete_day_off(tc.tenant_id, tc.user.user_id, id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Turns a holiday of the group's region on or off.
#[utoipa::path(
    put,
    path = "/admin/schedule/holidays",
    tag = "holidays",
    request_body = SetHolidayDto,
    responses((status = 204)),
)]
pub async fn set_holiday(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<SetHolidayDto>,
) -> AppResult<StatusCode> {
    require_permission!(tc, Permission::ManageScheduleChanges);

    HolidayService::from_state(&s)
        .set_holiday(tc.tenant_id, tc.user.user_id, &dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
