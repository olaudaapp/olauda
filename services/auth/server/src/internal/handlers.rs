use super::{
    anomalies::AnomalyReader, database::DatabaseReader, event_log::EventLogReader,
    service::InternalService,
};
use crate::{
    common::{
        account::SessionInfo,
        extractors::{RecentAuth, ServiceCaller},
    },
    error::AppResult,
    internal::dto::{
        AccessControlsDto, AccountLanguageDto, AccountProfileDto, AccountSecurityStatsDto,
        AccountSignInDto, AlertEmailDto, CredentialsExport, DatabaseStatsDto, JobBacklogDto,
        SecurityAnomaliesDto, SecurityEventPageDto, SecurityEventSearchDto, SignInDayDto,
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use serde::Deserialize;
use utoipa::IntoParams;
use uuid::Uuid;

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct AccountPath {
    pub user_id: Uuid,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct AccountSessionPath {
    pub user_id: Uuid,
    pub family_id: Uuid,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SignInDaysQuery {
    pub days: i32,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AnomaliesQuery {
    /// How far back to look, up to four weeks.
    pub hours: i32,
}

/// What the API copies when it first sees the account.
#[utoipa::path(
    get,
    path = "/accounts/{user_id}",
    tag = "internal",
    params(AccountPath),
    responses((status = 200, body = AccountProfileDto)),
)]
pub async fn get_profile(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<Json<AccountProfileDto>> {
    Ok(Json(
        InternalService::from_state(&state)
            .profile(path.user_id)
            .await?,
    ))
}

#[utoipa::path(
    put,
    path = "/accounts/{user_id}/language",
    tag = "internal",
    params(AccountPath),
    request_body = AccountLanguageDto,
    responses((status = 204)),
)]
pub async fn set_language(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
    Json(dto): Json<AccountLanguageDto>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .set_language(path.user_id, dto.language)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The credentials part of the user's data export. An export holds every
/// way into the account, so it needs a recent sign-in.
#[utoipa::path(
    get,
    path = "/auth/export",
    tag = "internal",
    responses((status = 200, body = CredentialsExport)),
)]
pub async fn get_credentials_export(
    State(state): State<AppState>,
    RecentAuth(user): RecentAuth,
) -> AppResult<Json<CredentialsExport>> {
    Ok(Json(
        InternalService::from_state(&state)
            .credentials_export(user.user_id)
            .await?,
    ))
}

#[utoipa::path(
    put,
    path = "/accounts/{user_id}/suspension",
    tag = "internal",
    params(AccountPath),
    responses((status = 204)),
)]
pub async fn suspend_account(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .set_suspended(path.user_id, true)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/accounts/{user_id}/suspension",
    tag = "internal",
    params(AccountPath),
    responses((status = 204)),
)]
pub async fn lift_suspension(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .set_suspended(path.user_id, false)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/accounts/{user_id}",
    tag = "internal",
    params(AccountPath),
    responses((status = 204)),
)]
pub async fn delete_account_by_admin(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .delete(path.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/accounts/{user_id}/two-factor",
    tag = "internal",
    params(AccountPath),
    responses((status = 204)),
)]
pub async fn reset_two_factor(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .reset_two_factor(path.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/accounts/{user_id}/sessions",
    tag = "internal",
    params(AccountPath),
    responses((status = 200, body = Vec<SessionInfo>)),
)]
pub async fn list_account_sessions(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<Json<Vec<SessionInfo>>> {
    Ok(Json(
        crate::auth::token::TokenService::from_state(&state)
            .list_active_sessions(path.user_id)
            .await?,
    ))
}

/// Ends every session and browser sign-in of the account, AI assistants
/// included, without suspending it.
#[utoipa::path(
    delete,
    path = "/accounts/{user_id}/sessions",
    tag = "internal",
    params(AccountPath),
    responses((status = 204)),
)]
pub async fn end_account_sessions(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .end_sessions(path.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/accounts/{user_id}/sessions/{family_id}",
    tag = "internal",
    params(AccountSessionPath),
    responses((status = 204)),
)]
pub async fn end_account_session(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountSessionPath>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .end_session(path.user_id, path.family_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// How the account signs in, for support.
#[utoipa::path(
    get,
    path = "/accounts/{user_id}/sign-in",
    tag = "internal",
    params(AccountPath),
    responses((status = 200, body = AccountSignInDto)),
)]
pub async fn get_account_sign_in(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(path): Path<AccountPath>,
) -> AppResult<Json<AccountSignInDto>> {
    Ok(Json(
        InternalService::from_state(&state)
            .sign_in_methods(path.user_id)
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/stats/account-security",
    tag = "internal",
    responses((status = 200, body = AccountSecurityStatsDto)),
)]
pub async fn get_security_stats(
    State(state): State<AppState>,
    _: ServiceCaller,
) -> AppResult<Json<AccountSecurityStatsDto>> {
    Ok(Json(
        InternalService::from_state(&state).security_stats().await?,
    ))
}

#[utoipa::path(
    get,
    path = "/stats/sign-ins",
    tag = "internal",
    params(SignInDaysQuery),
    responses((status = 200, body = Vec<SignInDayDto>)),
)]
pub async fn get_sign_in_days(
    State(state): State<AppState>,
    _: ServiceCaller,
    Query(query): Query<SignInDaysQuery>,
) -> AppResult<Json<Vec<SignInDayDto>>> {
    Ok(Json(
        InternalService::from_state(&state)
            .sign_in_days(query.days)
            .await?,
    ))
}

#[utoipa::path(
    put,
    path = "/access-controls",
    tag = "internal",
    request_body = AccessControlsDto,
    responses((status = 204)),
)]
pub async fn set_access_controls(
    State(state): State<AppState>,
    _: ServiceCaller,
    Json(dto): Json<AccessControlsDto>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .set_access_controls(dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// A page of the security events, for the superadmins' event log.
#[utoipa::path(
    post,
    path = "/events/search",
    tag = "internal",
    request_body = SecurityEventSearchDto,
    responses((status = 200, body = SecurityEventPageDto)),
)]
pub async fn search_events(
    State(state): State<AppState>,
    _: ServiceCaller,
    Json(search): Json<SecurityEventSearchDto>,
) -> AppResult<Json<SecurityEventPageDto>> {
    Ok(Json(
        EventLogReader::from_state(&state).page(&search).await?,
    ))
}

/// How far the scheduled jobs are behind, for the superadmin overview.
#[utoipa::path(
    get,
    path = "/background-jobs",
    tag = "internal",
    responses((status = 200, body = Vec<JobBacklogDto>)),
)]
pub async fn get_job_backlog(
    State(state): State<AppState>,
    _: ServiceCaller,
) -> AppResult<Json<Vec<JobBacklogDto>>> {
    Ok(Json(
        EventLogReader::from_state(&state).job_backlog().await?,
    ))
}

/// Emails the superadmins what needs their attention. The API knows what and
/// who they are, this server their addresses.
#[utoipa::path(
    post,
    path = "/alert-emails",
    tag = "internal",
    request_body = AlertEmailDto,
    responses((status = 204)),
)]
pub async fn send_alert_emails(
    State(state): State<AppState>,
    _: ServiceCaller,
    Json(dto): Json<AlertEmailDto>,
) -> AppResult<StatusCode> {
    InternalService::from_state(&state)
        .send_alert_emails(&dto)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Failed sign-ins of the last `hours`, for the superadmins' security page.
#[utoipa::path(
    get,
    path = "/security/anomalies",
    tag = "internal",
    params(AnomaliesQuery),
    responses((status = 200, body = SecurityAnomaliesDto)),
)]
pub async fn get_security_anomalies(
    State(state): State<AppState>,
    _: ServiceCaller,
    Query(query): Query<AnomaliesQuery>,
) -> AppResult<Json<SecurityAnomaliesDto>> {
    Ok(Json(
        AnomalyReader::from_state(&state).read(query.hours).await?,
    ))
}

/// The database's size, load and backups, for the superadmins' database page.
#[utoipa::path(
    get,
    path = "/database",
    tag = "internal",
    responses((status = 200, body = DatabaseStatsDto)),
)]
pub async fn get_database_stats(
    State(state): State<AppState>,
    _: ServiceCaller,
) -> AppResult<Json<DatabaseStatsDto>> {
    Ok(Json(DatabaseReader::new(&state.db).read().await?))
}
