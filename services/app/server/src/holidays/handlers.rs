use super::{
    dto::{
        DetectedHolidayRegionDto, HolidayAreasDto, HolidayCountryDto, HolidayDto, HolidaysQuery,
    },
    service::HolidayService,
};
use crate::{
    common::{
        client::ClientInfo,
        extractors::{AuthUser, TenantContext},
    },
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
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

/// The public and school holidays where the group's school is.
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
