use super::{
    attention,
    background_jobs::read_background_jobs,
    database::read_databases,
    dto::*,
    event_log::{
        dto::{EventLogPage, EventLogQuery},
        service::EventLogService,
    },
    network_security::NetworkSecurityService,
    service::{
        SuperAdminService, read_email_activity, read_email_quota, read_server_metrics,
        superadmin_caller,
    },
};
use crate::{
    common::{
        client::ClientInfo,
        pagination::Window,
        role::{MemberRole, Role},
    },
    error::AppResult,
    group::admin::service::GroupAdminService,
    identity::{
        account_settings::SessionInfo,
        bans,
        extractors::SuperAdmin,
        service_api::{NetworkBlockDto, SecurityAnomaliesDto},
    },
    reports::{
        dto::{ReportDecisionDto, ReportPageDto, ReportsQuery},
        service::ReportsService,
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
pub struct MembershipPath {
    /// The member.
    pub id: Uuid,
    pub group_id: Uuid,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct UserSessionPath {
    /// The user.
    pub id: Uuid,
    pub session_id: Uuid,
}

/// What needs a look right now, faults before the work that waits.
#[utoipa::path(
    get,
    path = "/admin/attention",
    tag = "admin",
    responses((status = 200, body = Vec<AttentionItemDto>)),
)]
pub async fn get_attention(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> Json<Vec<AttentionItemDto>> {
    Json(attention::read(&s).await)
}

#[utoipa::path(
    get,
    path = "/admin/stats",
    tag = "admin",
    responses((status = 200, body = StatsDto)),
)]
pub async fn get_stats(State(s): State<AppState>, _: SuperAdmin) -> AppResult<Json<StatsDto>> {
    Ok(Json(SuperAdminService::from_state(&s).get_stats().await?))
}

#[utoipa::path(
    get,
    path = "/admin/stats/daily",
    tag = "admin",
    responses((status = 200, body = Vec<DailyActivityDto>)),
)]
pub async fn get_daily_activity(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<Vec<DailyActivityDto>>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_daily_activity()
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/stats/account-security",
    tag = "admin",
    responses((status = 200, body = AccountSecurityDto)),
)]
pub async fn get_account_security(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<AccountSecurityDto>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_account_security()
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/stats/clients",
    tag = "admin",
    responses((status = 200, body = ClientStatsDto)),
)]
pub async fn get_client_stats(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<ClientStatsDto>> {
    Ok(Json(
        SuperAdminService::from_state(&s).get_client_stats().await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/stats/account-activity",
    tag = "admin",
    responses((status = 200, body = AccountActivityDto)),
)]
pub async fn get_account_activity(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<AccountActivityDto>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_account_activity()
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/stats/weekly-rhythm",
    tag = "admin",
    responses((status = 200, body = WeeklyRhythmDto)),
)]
pub async fn get_weekly_rhythm(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<WeeklyRhythmDto>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_weekly_rhythm()
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/server-metrics",
    tag = "admin",
    params(ServerMetricsQuery),
    responses((status = 200, body = ServerMetricsDto)),
)]
pub async fn get_server_metrics(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(q): Query<ServerMetricsQuery>,
) -> AppResult<Json<ServerMetricsDto>> {
    Ok(Json(read_server_metrics(&s.db, &s.hetzner, q.range).await?))
}

#[utoipa::path(
    get,
    path = "/admin/emails/activity",
    tag = "admin",
    responses((status = 200, body = EmailActivityDto)),
)]
pub async fn get_email_activity(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<EmailActivityDto>> {
    Ok(Json(read_email_activity(&s.email).await?))
}

#[utoipa::path(
    get,
    path = "/admin/emails/quota",
    tag = "admin",
    responses((status = 200, body = EmailQuotaDto)),
)]
pub async fn get_email_quota(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<EmailQuotaDto>> {
    Ok(Json(read_email_quota(&s.email).await?))
}

#[utoipa::path(
    get,
    path = "/admin/background-jobs",
    tag = "admin",
    responses((status = 200, body = Vec<BackgroundJobDto>)),
)]
pub async fn get_background_jobs(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<Vec<BackgroundJobDto>>> {
    Ok(Json(read_background_jobs(&s).await?))
}

#[utoipa::path(
    get,
    path = "/admin/groups",
    tag = "admin",
    params(GroupsQuery),
    responses((status = 200, body = Window<AdminGroupDto>)),
)]
pub async fn list_admin_groups(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(q): Query<GroupsQuery>,
) -> AppResult<Json<Window<AdminGroupDto>>> {
    Ok(Json(
        SuperAdminService::from_state(&s).list_groups(&q).await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/groups/{id}",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = AdminGroupDto)),
)]
pub async fn get_admin_group(
    State(s): State<AppState>,
    _: SuperAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminGroupDto>> {
    Ok(Json(SuperAdminService::from_state(&s).get_group(id).await?))
}

/// The owner first, then admins, moderators and members, each by name.
#[utoipa::path(
    get,
    path = "/admin/groups/{id}/members",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = Vec<AdminMemberDto>)),
)]
pub async fn get_group_members(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Vec<AdminMemberDto>>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_group_members(id, admin.user_id)
            .await?,
    ))
}

/// Only superadmins can open a banned group; its invites admit nobody.
#[utoipa::path(
    post,
    path = "/admin/groups/{id}/ban",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn ban_group(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .ban_group(id, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/groups/{id}/ban",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn unban_group(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .unban_group(id, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/groups/{id}",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn delete_admin_group(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .delete_group(id, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/admin/users",
    tag = "admin",
    params(UsersQuery),
    responses((status = 200, body = Window<AdminUserDto>)),
)]
pub async fn list_admin_users(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(q): Query<UsersQuery>,
) -> AppResult<Json<Window<AdminUserDto>>> {
    Ok(Json(
        SuperAdminService::from_state(&s).list_users(&q).await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/users/{id}",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = AdminUserDetailsDto)),
)]
pub async fn get_admin_user(
    State(s): State<AppState>,
    _: SuperAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminUserDetailsDto>> {
    Ok(Json(SuperAdminService::from_state(&s).get_user(id).await?))
}

/// The security and activity logs, newest or oldest first, a page at a time.
#[utoipa::path(
    get,
    path = "/admin/events",
    tag = "admin",
    params(EventLogQuery),
    responses((status = 200, body = EventLogPage)),
)]
pub async fn get_events(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(q): Query<EventLogQuery>,
) -> AppResult<Json<EventLogPage>> {
    Ok(Json(EventLogService::from_state(&s).page(&q).await?))
}

#[utoipa::path(
    get,
    path = "/admin/users/{id}/groups",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = Vec<UserMembershipDto>)),
)]
pub async fn get_user_memberships(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Vec<UserMembershipDto>>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .get_user_memberships(id, admin.user_id)
            .await?,
    ))
}

/// Picking "owner" hands the group over; the previous owner stays as admin.
#[utoipa::path(
    patch,
    path = "/admin/users/{id}/groups/{group_id}/role",
    tag = "admin",
    params(MembershipPath),
    request_body = ChangeMembershipRoleDto,
    responses((status = 204)),
)]
pub async fn change_membership_role(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(MembershipPath { id, group_id }): Path<MembershipPath>,
    Json(dto): Json<ChangeMembershipRoleDto>,
) -> AppResult<StatusCode> {
    let groups = GroupAdminService::from_state(&s);
    let caller = superadmin_caller(admin.user_id);

    let role = match dto.role {
        MemberRole::Owner => {
            groups
                .transfer_ownership(group_id, caller, id, &client)
                .await?;
            return Ok(StatusCode::NO_CONTENT);
        }
        MemberRole::Admin => Role::Admin,
        MemberRole::Moderator => Role::Moderator,
        MemberRole::User => Role::User,
    };
    groups
        .change_member_role(group_id, caller, id, role, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/admin/users/{id}/sessions",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = Vec<SessionInfo>)),
)]
pub async fn list_user_sessions(
    State(s): State<AppState>,
    _: SuperAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Vec<SessionInfo>>> {
    Ok(Json(
        SuperAdminService::from_state(&s)
            .list_user_sessions(id)
            .await?,
    ))
}

/// Superadmins' sessions are refused; they end their own.
#[utoipa::path(
    delete,
    path = "/admin/users/{id}/sessions/{session_id}",
    tag = "admin",
    params(UserSessionPath),
    responses((status = 204)),
)]
pub async fn sign_out_user_session(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(UserSessionPath { id, session_id }): Path<UserSessionPath>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .sign_out_user_session(id, session_id, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Ends every session and browser sign-in of the user, AI assistants
/// included, without banning them. Superadmins are refused.
#[utoipa::path(
    delete,
    path = "/admin/users/{id}/sessions",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn sign_out_user(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(target): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .sign_out_user(target, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Ends every session of the user at once.
#[utoipa::path(
    post,
    path = "/admin/users/{id}/ban",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn ban_user(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(target): Path<Uuid>,
) -> AppResult<StatusCode> {
    bans::ban_user(&s.db, &s.auth_server, target, admin.user_id, &client).await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/users/{id}/ban",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn unban_user(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(target): Path<Uuid>,
) -> AppResult<StatusCode> {
    bans::unban_user(&s.db, &s.auth_server, target, admin.user_id, &client).await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/users/{id}/mfa",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn reset_user_mfa(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(target): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .reset_user_mfa(target, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/users/{id}",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn delete_admin_user(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(target): Path<Uuid>,
) -> AppResult<StatusCode> {
    SuperAdminService::from_state(&s)
        .delete_user(target, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The reports of one status, from members, automatic screening or both:
/// open ones oldest first, decided ones latest decision first.
#[utoipa::path(
    get,
    path = "/admin/reports",
    tag = "admin",
    params(ReportsQuery),
    responses((status = 200, body = ReportPageDto)),
)]
pub async fn get_reports(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(query): Query<ReportsQuery>,
) -> AppResult<Json<ReportPageDto>> {
    Ok(Json(
        ReportsService::from_state(&s)
            .list(query.status, query.source)
            .await?,
    ))
}

/// Decides a report, together with every other open report about the same
/// content.
#[utoipa::path(
    post,
    path = "/admin/reports/{id}/decision",
    tag = "admin",
    params(("id" = Uuid, Path)),
    request_body = ReportDecisionDto,
    responses((status = 204)),
)]
pub async fn decide_report(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(id): Path<Uuid>,
    Json(dto): Json<ReportDecisionDto>,
) -> AppResult<StatusCode> {
    ReportsService::from_state(&s)
        .decide(id, dto.action, admin.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Failed sign-ins of the range: totals, the networks they came from and the
/// accounts they were aimed at.
#[utoipa::path(
    get,
    path = "/admin/security/anomalies",
    tag = "admin",
    params(AnomaliesQuery),
    responses((status = 200, body = SecurityAnomaliesDto)),
)]
pub async fn get_security_anomalies(
    State(s): State<AppState>,
    _: SuperAdmin,
    Query(query): Query<AnomaliesQuery>,
) -> AppResult<Json<SecurityAnomaliesDto>> {
    Ok(Json(
        NetworkSecurityService::from_state(&s)
            .anomalies(query.range)
            .await?,
    ))
}

/// The networks blocked from signing in and up now, newest first.
#[utoipa::path(
    get,
    path = "/admin/network-blocks",
    tag = "admin",
    responses((status = 200, body = Vec<NetworkBlockDto>)),
)]
pub async fn list_network_blocks(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<Vec<NetworkBlockDto>>> {
    Ok(Json(NetworkSecurityService::from_state(&s).blocks().await?))
}

/// Blocks a network from signing in and up, or renews its block.
#[utoipa::path(
    post,
    path = "/admin/network-blocks",
    tag = "admin",
    request_body = BlockNetworkDto,
    responses((status = 200, body = NetworkBlockDto)),
)]
pub async fn block_network(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Json(dto): Json<BlockNetworkDto>,
) -> AppResult<Json<NetworkBlockDto>> {
    Ok(Json(
        NetworkSecurityService::from_state(&s)
            .block(&dto, admin.user_id, &client)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/network-blocks/{id}",
    tag = "admin",
    params(("id" = Uuid, Path)),
    responses((status = 204)),
)]
pub async fn unblock_network(
    State(s): State<AppState>,
    SuperAdmin(admin): SuperAdmin,
    client: ClientInfo,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    NetworkSecurityService::from_state(&s)
        .unblock(id, admin.user_id, &client)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The size, load and backups of the API's database and the authorization
/// server's.
#[utoipa::path(
    get,
    path = "/admin/database",
    tag = "admin",
    responses((status = 200, body = DatabasesDto)),
)]
pub async fn get_databases(
    State(s): State<AppState>,
    _: SuperAdmin,
) -> AppResult<Json<DatabasesDto>> {
    Ok(Json(read_databases(&s).await?))
}
