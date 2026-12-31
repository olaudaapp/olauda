use super::{
    admin::service::{GroupAdminService, GroupSettingsChanges},
    dto::*,
    invite_token::InviteToken,
    join_requests::{JoinRequestsService, request_not_found},
    member_policy::Caller,
    service::{AcceptInviteParams, CreateGroupParams, GroupService},
};
use crate::{
    common::{
        client::ClientInfo,
        created::CreatedDto,
        link_token::LinkToken,
        names::{DisplayName, GROUP_NAME_MAX_CHARS},
        path_params::{IdPath, MemberPath},
        permission::{GroupPermissions, Permission},
        validated_json::ValidatedJson,
    },
    error::{AppError, AppResult},
    holidays::service::HolidayService,
    identity::extractors::{AuthUser, OptionalAuth, TenantContext},
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    response::Html,
};

/// Only the owner and superadmins may manage what decides everybody's rights.
fn require_owner_rights(tc: &TenantContext) -> AppResult<()> {
    if tc.has_owner_rights() {
        Ok(())
    } else {
        Err(AppError::forbidden(
            "Only the group owner or a superadmin can do this.",
        ))
    }
}

#[utoipa::path(
    post,
    path = "/invites",
    tag = "groups",
    responses((status = 201, body = InviteCreatedDto)),
)]
pub async fn create_invite(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
) -> AppResult<(StatusCode, Json<InviteCreatedDto>)> {
    tc.require(Permission::InviteMembers)?;

    let invite = GroupService::from_state(&s)
        .create_invite(tc.tenant_id, tc.user.user_id, &client)
        .await?;

    Ok((StatusCode::CREATED, Json(invite)))
}

/// What an invite link leads to; signing in is optional.
#[utoipa::path(
    get,
    path = "/invites/{token}",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 200, body = InvitePreviewDto)),
)]
pub async fn get_invite(
    State(s): State<AppState>,
    OptionalAuth(user): OptionalAuth,
    Path(token): Path<String>,
) -> AppResult<Json<InvitePreviewDto>> {
    let token: InviteToken = token.parse()?;

    Ok(Json(
        GroupService::from_state(&s)
            .get_invite(&token, user.map(|u| u.user_id))
            .await?,
    ))
}

/// The tags messengers build an invite link's preview from, for the head of
/// the link's page.
#[utoipa::path(
    get,
    path = "/invites/{token}/link-preview",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 200, body = String, content_type = "text/html")),
)]
pub async fn get_invite_link_preview(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> AppResult<Html<String>> {
    let token: InviteToken = token.parse()?;
    let preview = GroupService::from_state(&s)
        .get_link_preview(&token)
        .await?;

    Ok(Html(preview.to_html(&s.config.app_origin)))
}

#[utoipa::path(
    post,
    path = "/invites/{token}/accept",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 200, body = InviteAcceptedDto)),
)]
pub async fn accept_invite(
    State(s): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<Json<InviteAcceptedDto>> {
    let token: InviteToken = token.parse()?;

    Ok(Json(
        GroupService::from_state(&s)
            .accept_invite(AcceptInviteParams {
                user_id: user.user_id,
                token: &token,
                client: &client,
            })
            .await?,
    ))
}

fn parse_request_token(raw: &str) -> AppResult<LinkToken> {
    raw.parse().map_err(|_| request_not_found())
}

/// Asks to join the group a share link shows something of, signed in or not.
/// The caller sends the link to the group themselves.
#[utoipa::path(
    post,
    path = "/join-requests",
    tag = "groups",
    request_body = CreateJoinRequestDto,
    responses((status = 201)),
)]
pub async fn create_join_request(
    State(s): State<AppState>,
    OptionalAuth(user): OptionalAuth,
    Json(dto): Json<CreateJoinRequestDto>,
) -> AppResult<StatusCode> {
    JoinRequestsService::from_state(&s)
        .create(&s, user.map(|u| u.user_id), &dto)
        .await?;

    Ok(StatusCode::CREATED)
}

/// What the link of someone who asks to join leads to; signing in is optional.
#[utoipa::path(
    get,
    path = "/join-requests/{token}",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 200, body = JoinRequestDto)),
)]
pub async fn get_join_request(
    State(s): State<AppState>,
    OptionalAuth(user): OptionalAuth,
    Path(token): Path<String>,
) -> AppResult<Json<JoinRequestDto>> {
    Ok(Json(
        JoinRequestsService::from_state(&s)
            .get(&parse_request_token(&token)?, user)
            .await?,
    ))
}

/// The tags messengers build the link's preview from, for the head of its
/// page.
#[utoipa::path(
    get,
    path = "/join-requests/{token}/link-preview",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 200, body = String, content_type = "text/html")),
)]
pub async fn get_join_request_link_preview(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> AppResult<Html<String>> {
    let preview = JoinRequestsService::from_state(&s)
        .link_preview(&parse_request_token(&token)?)
        .await?;

    Ok(Html(preview.to_html(&s.config.app_origin)))
}

/// Lets whoever made the request join. For members who may invite.
#[utoipa::path(
    post,
    path = "/join-requests/{token}/allow",
    tag = "groups",
    params(("token" = String, Path)),
    responses((status = 204)),
)]
pub async fn allow_join_request(
    State(s): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<StatusCode> {
    JoinRequestsService::from_state(&s)
        .allow(&parse_request_token(&token)?, user, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Joins the group once a member allowed it. Only for whoever made the
/// request.
#[utoipa::path(
    post,
    path = "/join-requests/{token}/accept",
    tag = "groups",
    params(("token" = String, Path)),
    request_body = AcceptJoinRequestDto,
    responses((status = 200, body = JoinRequestAcceptedDto)),
)]
pub async fn accept_join_request(
    State(s): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(token): Path<String>,
    Json(dto): Json<AcceptJoinRequestDto>,
) -> AppResult<Json<JoinRequestAcceptedDto>> {
    Ok(Json(
        JoinRequestsService::from_state(&s)
            .accept(
                &s,
                &parse_request_token(&token)?,
                dto.secret.as_ref(),
                user.user_id,
                &client,
            )
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/groups",
    tag = "groups",
    request_body = CreateGroupDto,
    responses((status = 201, body = CreatedDto)),
)]
pub async fn create_group(
    State(s): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Json(dto): Json<CreateGroupDto>,
) -> AppResult<(StatusCode, Json<CreatedDto>)> {
    let group_name = DisplayName::parse(&dto.group_name, GROUP_NAME_MAX_CHARS, "groupName")?;
    let holiday_region = match &dto.holiday_region {
        Some(region) => Some(HolidayService::from_state(&s).check_region(region).await?),
        None => None,
    };

    let id = GroupService::from_state(&s)
        .create_group(CreateGroupParams {
            user_id: user.user_id,
            group_name: &group_name,
            avatar_id: dto.avatar_id,
            group_type: dto.group_type,
            dalton_enabled: dto.dalton_enabled,
            holiday_region,
            limits_exams: dto.limits_exams,
            client: &client,
        })
        .await?;

    Ok((StatusCode::CREATED, Json(CreatedDto { id })))
}

/// The caller's groups and where the app opens; answers signed-out callers
/// too, which is how the client learns whether a session exists.
#[utoipa::path(
    get,
    path = "/groups/status",
    tag = "groups",
    responses((status = 200, body = GroupStatusDto)),
)]
pub async fn get_groups_status(
    State(s): State<AppState>,
    OptionalAuth(user): OptionalAuth,
) -> AppResult<Json<GroupStatusDto>> {
    Ok(Json(
        GroupService::from_state(&s)
            .get_status(user.map(|u| u.user_id))
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/",
    tag = "groups",
    responses((status = 200, body = GroupSummaryDto)),
)]
pub async fn get_group(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<GroupSummaryDto>> {
    Ok(Json(GroupService::from_state(&s).get_group(&tc).await?))
}

/// Remembers the group as where the app opens next time.
#[utoipa::path(
    post,
    path = "/visit",
    tag = "groups",
    responses((status = 204)),
)]
pub async fn record_visit(State(s): State<AppState>, tc: TenantContext) -> AppResult<StatusCode> {
    GroupService::from_state(&s)
        .record_visit(tc.user.user_id, tc.tenant_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/leave",
    tag = "groups",
    responses((status = 204)),
)]
pub async fn leave_group(State(s): State<AppState>, tc: TenantContext) -> AppResult<StatusCode> {
    GroupService::from_state(&s)
        .leave_group(tc.user.user_id, tc.tenant_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Every member may see who else is in the group, by name and picture but
/// never by email.
#[utoipa::path(
    get,
    path = "/members",
    tag = "groups",
    responses((status = 200, body = Vec<GroupMemberDto>)),
)]
pub async fn get_members(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<GroupMemberDto>>> {
    Ok(Json(
        GroupService::from_state(&s)
            .list_members(tc.tenant_id, tc.group_owner_id, Caller::from_tenant(&tc))
            .await?,
    ))
}

#[utoipa::path(
    get,
    path = "/admin/banned-users",
    tag = "groups",
    responses((status = 200, body = Vec<BannedMemberDto>)),
)]
pub async fn get_banned_users(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<BannedMemberDto>>> {
    tc.require(Permission::ModerateMembers)?;

    Ok(Json(
        GroupAdminService::from_state(&s)
            .get_banned_users(tc.tenant_id)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/banned-users/{user_id}",
    tag = "groups",
    params(MemberPath),
    responses((status = 204)),
)]
pub async fn revert_ban(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(MemberPath { user_id: target }): Path<MemberPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::ModerateMembers)?;

    GroupAdminService::from_state(&s)
        .revert_ban(tc.tenant_id, tc.user.user_id, target, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    patch,
    path = "/admin/members/{user_id}/role",
    tag = "groups",
    params(MemberPath),
    request_body = ChangeMemberRoleDto,
    responses((status = 204)),
)]
pub async fn change_member_role(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(MemberPath { user_id: target }): Path<MemberPath>,
    Json(dto): Json<ChangeMemberRoleDto>,
) -> AppResult<StatusCode> {
    GroupAdminService::from_state(&s)
        .change_member_role(
            tc.tenant_id,
            Caller::from_tenant(&tc),
            target,
            dto.role,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The previous owner stays in the group as an admin.
#[utoipa::path(
    post,
    path = "/admin/transfer-ownership",
    tag = "groups",
    request_body = TransferOwnershipDto,
    responses((status = 204)),
)]
pub async fn transfer_ownership(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Json(dto): Json<TransferOwnershipDto>,
) -> AppResult<StatusCode> {
    GroupAdminService::from_state(&s)
        .transfer_ownership(
            tc.tenant_id,
            Caller::from_tenant(&tc),
            dto.target_user_id,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    put,
    path = "/admin/members/{user_id}/mute",
    tag = "groups",
    params(MemberPath),
    responses((status = 204)),
)]
pub async fn mute_member(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(MemberPath { user_id: target }): Path<MemberPath>,
) -> AppResult<StatusCode> {
    GroupAdminService::from_state(&s)
        .mute_member(tc.tenant_id, Caller::from_tenant(&tc), target, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/members/{user_id}/mute",
    tag = "groups",
    params(MemberPath),
    responses((status = 204)),
)]
pub async fn unmute_member(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(MemberPath { user_id: target }): Path<MemberPath>,
) -> AppResult<StatusCode> {
    GroupAdminService::from_state(&s)
        .unmute_member(tc.tenant_id, Caller::from_tenant(&tc), target, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/admin/members/{user_id}",
    tag = "groups",
    params(MemberPath, RemoveMemberQuery),
    responses((status = 204)),
)]
pub async fn remove_member(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(MemberPath { user_id: target }): Path<MemberPath>,
    Query(q): Query<RemoveMemberQuery>,
) -> AppResult<StatusCode> {
    GroupAdminService::from_state(&s)
        .remove_member(
            tc.tenant_id,
            Caller::from_tenant(&tc),
            target,
            q.ban,
            &client,
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The group's profile (name, picture), configuration (type, Dalton, AI
/// processing, region, exam limit, how long tasks are kept) and school days
/// need separate permissions.
#[utoipa::path(
    patch,
    path = "/admin/settings",
    tag = "groups",
    request_body = UpdateGroupSettingsDto,
    responses((status = 204)),
)]
pub async fn update_group_settings(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<UpdateGroupSettingsDto>,
) -> AppResult<StatusCode> {
    let name = dto
        .name
        .as_deref()
        .map(|name| DisplayName::parse(name, GROUP_NAME_MAX_CHARS, "name"))
        .transpose()?;

    let edits_profile = name.is_some() || dto.avatar_id.is_some();
    let edits_configuration = dto.group_type.is_some()
        || dto.dalton_enabled.is_some()
        || dto.ai_processing.is_some()
        || dto.limits_exams.is_some()
        || dto.kept_days.is_some()
        || dto.holiday_region.is_some();
    let edits_schedule = dto.school_days.is_some();
    if !edits_profile && !edits_configuration && !edits_schedule {
        return Err(AppError::bad_request("Nothing to change."));
    }

    if edits_profile {
        tc.require(Permission::EditGroupProfile)?;
    }
    if edits_configuration {
        tc.require(Permission::EditGroupConfiguration)?;
    }
    if edits_schedule {
        tc.require(Permission::EditSchedule)?;
    }

    let holiday_region = match &dto.holiday_region {
        Some(Some(region)) => Some(Some(
            HolidayService::from_state(&s).check_region(region).await?,
        )),
        Some(None) => Some(None),
        None => None,
    };

    GroupAdminService::from_state(&s)
        .update_settings(
            tc.tenant_id,
            tc.user.user_id,
            GroupSettingsChanges {
                name: name.as_ref(),
                avatar_id: dto.avatar_id,
                group_type: dto.group_type,
                dalton_enabled: dto.dalton_enabled,
                ai_processing: dto.ai_processing,
                limits_exams: dto.limits_exams,
                kept_days: dto.kept_days,
                school_days: dto.school_days,
                holiday_region,
            },
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/admin/permissions",
    tag = "groups",
    responses((status = 200, body = GroupPermissions)),
)]
pub async fn get_permissions(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<GroupPermissions>> {
    require_owner_rights(&tc)?;

    Ok(Json(
        GroupAdminService::from_state(&s)
            .get_permissions(tc.tenant_id)
            .await?,
    ))
}

#[utoipa::path(
    patch,
    path = "/admin/permissions",
    tag = "groups",
    request_body = UpdateGroupPermissionsDto,
    responses((status = 200, body = GroupPermissions)),
)]
pub async fn update_permissions(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    ValidatedJson(dto): ValidatedJson<UpdateGroupPermissionsDto>,
) -> AppResult<Json<GroupPermissions>> {
    require_owner_rights(&tc)?;

    Ok(Json(
        GroupAdminService::from_state(&s)
            .update_permissions(tc.tenant_id, tc.user.user_id, &dto.permissions, &client)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/",
    tag = "groups",
    responses((status = 204)),
)]
pub async fn delete_group(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    require_owner_rights(&tc)?;

    GroupAdminService::from_state(&s)
        .delete_group(tc.tenant_id, tc.user.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/admin/invites",
    tag = "groups",
    responses((status = 200, body = Vec<GroupInviteDto>)),
)]
pub async fn get_invites(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<Vec<GroupInviteDto>>> {
    tc.require(Permission::ModerateMembers)?;

    Ok(Json(
        GroupAdminService::from_state(&s)
            .get_invites(tc.tenant_id)
            .await?,
    ))
}

/// The group's invite for several people, such as a link for the class chat.
/// While it opens, everyone asking gets the same one; otherwise a new one is
/// created. It lets many people in, so it takes the right to remove members
/// on top of the one to invite them.
#[utoipa::path(
    put,
    path = "/admin/invites/shared",
    tag = "groups",
    responses((status = 200, body = GroupInviteDto)),
)]
pub async fn ensure_shared_invite(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
) -> AppResult<Json<GroupInviteDto>> {
    tc.require(Permission::InviteMembers)?;
    tc.require(Permission::ModerateMembers)?;

    Ok(Json(
        GroupAdminService::from_state(&s)
            .ensure_shared_invite(tc.tenant_id, tc.user.user_id, &client)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/admin/invites/{id}",
    tag = "groups",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn revoke_invite(
    State(s): State<AppState>,
    tc: TenantContext,
    client: ClientInfo,
    Path(IdPath { id: invite_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    tc.require(Permission::ModerateMembers)?;

    GroupAdminService::from_state(&s)
        .revoke_invite(tc.tenant_id, tc.user.user_id, invite_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}
