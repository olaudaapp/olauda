use super::{
    dto::*,
    service::{ProfileChanges, UserService},
    user_agent::ClientPlatform,
};
use crate::{
    common::{
        app_version,
        client::ClientInfo,
        cloudinary::Delivery,
        names::{DisplayName, USER_NAME_MAX_CHARS},
        path_params::IdPath,
        role::Role,
    },
    error::{AppError, AppResult},
    identity::{
        account_settings::SignInMethods,
        client::OnBehalf,
        extractors::{AuthUser, OptionalAuth, TenantContext},
        service_api::AccountLanguageDto,
        standing::is_superadmin,
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header},
};
use reqwest::Method;

/// Chooses whether this group's views show only the member's own courses.
#[utoipa::path(
    patch,
    path = "/me/personalization",
    tag = "user",
    request_body = UpdatePersonalizationDto,
    responses((status = 204)),
)]
pub async fn update_personalization(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<UpdatePersonalizationDto>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .update_personalization(tc.user.user_id, tc.tenant_id, dto.personalized)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Turns this group's notifications on or off for the caller.
#[utoipa::path(
    patch,
    path = "/me/notifications",
    tag = "user",
    request_body = UpdateGroupNotificationsDto,
    responses((status = 204)),
)]
pub async fn update_group_notifications(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<UpdateGroupNotificationsDto>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .update_group_notifications(tc.user.user_id, tc.tenant_id, dto.notifications)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Changes the name and picture every group the user is in shows them with.
#[utoipa::path(
    patch,
    path = "/user/profile",
    tag = "user",
    request_body = UpdateProfileDto,
    responses((status = 204)),
)]
pub async fn update_profile(
    State(s): State<AppState>,
    user: AuthUser,
    Json(dto): Json<UpdateProfileDto>,
) -> AppResult<StatusCode> {
    let name = dto
        .name
        .as_deref()
        .map(|name| DisplayName::parse(name, USER_NAME_MAX_CHARS, "name"))
        .transpose()?;
    if name.is_none() && dto.avatar_id.is_none() {
        return Err(AppError::bad_request("Nothing to change."));
    }

    UserService::from_state(&s)
        .update_profile(
            user.user_id,
            ProfileChanges {
                name: name.as_ref(),
                avatar_id: dto.avatar_id,
            },
        )
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Saves the named settings and keeps the others.
#[utoipa::path(
    patch,
    path = "/user/preferences",
    tag = "user",
    request_body = UpdatePreferencesDto,
    responses((status = 200, body = PreferencesDto)),
)]
pub async fn update_preferences(
    State(s): State<AppState>,
    user: AuthUser,
    Json(changes): Json<UpdatePreferencesDto>,
) -> AppResult<Json<PreferencesDto>> {
    // The authorization server writes the account's emails in the language
    // the user reads. Told first, so a refusal there leaves both languages
    // as they were instead of the app showing one the emails do not use.
    if let Some(language) = changes.language {
        s.auth_server
            .execute(
                Method::PUT,
                &format!("/accounts/{}/language", user.user_id),
                None,
                Some(&AccountLanguageDto { language }),
            )
            .await?;
    }

    let preferences = UserService::from_state(&s)
        .update_preferences(user.user_id, &changes)
        .await?;

    Ok(Json(preferences))
}

#[utoipa::path(
    put,
    path = "/user/dismissed-notices/{notice}",
    tag = "user",
    params(NoticePath),
    responses((status = 204)),
)]
pub async fn dismiss_notice(
    State(s): State<AppState>,
    user: AuthUser,
    Path(NoticePath { notice }): Path<NoticePath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .dismiss_notice(user.user_id, notice)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Replaces the member's course selection in this group.
#[utoipa::path(
    patch,
    path = "/me/courses",
    tag = "user",
    request_body = UpdateSetupDto,
    responses((status = 204)),
)]
pub async fn update_setup(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<UpdateSetupDto>,
) -> AppResult<StatusCode> {
    let courses = dto
        .courses
        .into_iter()
        .map(|c| (c.subject_id, c.course_id))
        .collect();

    UserService::from_state(&s)
        .update_setup(tc.user.user_id, tc.tenant_id, courses)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Clears the member's courses in this group and asks for them again.
#[utoipa::path(
    delete,
    path = "/me/courses",
    tag = "user",
    responses((status = 204)),
)]
pub async fn reset_setup(State(s): State<AppState>, tc: TenantContext) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .reset_setup(tc.user.user_id, tc.tenant_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The tasks the user checked off, in every group.
#[utoipa::path(
    get,
    path = "/user/checks",
    tag = "user",
    responses((status = 200, body = ItemIdsDto)),
)]
pub async fn get_checks(State(s): State<AppState>, user: AuthUser) -> AppResult<Json<ItemIdsDto>> {
    Ok(Json(
        UserService::from_state(&s).get_checks(user.user_id).await?,
    ))
}

/// The tasks the user pinned, in every group.
#[utoipa::path(
    get,
    path = "/user/pins",
    tag = "user",
    responses((status = 200, body = ItemIdsDto)),
)]
pub async fn get_pins(State(s): State<AppState>, user: AuthUser) -> AppResult<Json<ItemIdsDto>> {
    Ok(Json(
        UserService::from_state(&s).get_pins(user.user_id).await?,
    ))
}

/// The tasks the user moved into or kept out of the archive, in every group.
#[utoipa::path(
    get,
    path = "/user/visibility",
    tag = "user",
    responses((status = 200, body = VisibilityDto)),
)]
pub async fn get_visibility(
    State(s): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<VisibilityDto>> {
    Ok(Json(
        UserService::from_state(&s)
            .get_visibility(user.user_id)
            .await?,
    ))
}

#[utoipa::path(
    post,
    path = "/items/{id}/visibility",
    tag = "user",
    params(IdPath),
    request_body = VisibilityStatusDto,
    responses((status = 204)),
)]
pub async fn set_visibility(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
    Json(dto): Json<VisibilityStatusDto>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .set_visibility(tc.tenant_id, item_id, tc.user.user_id, dto.status)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/items/{id}/visibility",
    tag = "user",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn remove_visibility(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .remove_visibility(tc.tenant_id, item_id, tc.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/user/activity/pageload",
    tag = "user",
    request_body = Option<PageLoadDto>,
    responses((status = 204)),
)]
pub async fn log_page_load(
    State(s): State<AppState>,
    user: AuthUser,
    headers: HeaderMap,
    // Optional, so clients from before the body still log their app opens.
    dto: Option<Json<PageLoadDto>>,
) -> AppResult<StatusCode> {
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown");
    let platform = ClientPlatform::from_header(
        headers
            .get(app_version::PLATFORM_HEADER)
            .and_then(|v| v.to_str().ok()),
    );
    let Json(dto) = dto.unwrap_or_default();

    UserService::from_state(&s)
        .log_page_load(user.user_id, ua, dto.touch_screen, platform)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/items/{id}/check",
    tag = "user",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn check_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .check_item(tc.tenant_id, item_id, tc.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/items/{id}/check",
    tag = "user",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn uncheck_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .uncheck_item(tc.tenant_id, item_id, tc.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/items/{id}/pin",
    tag = "user",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn pin_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .pin_item(tc.tenant_id, item_id, tc.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    delete,
    path = "/items/{id}/pin",
    tag = "user",
    params(IdPath),
    responses((status = 204)),
)]
pub async fn unpin_item(
    State(s): State<AppState>,
    tc: TenantContext,
    Path(IdPath { id: item_id }): Path<IdPath>,
) -> AppResult<StatusCode> {
    UserService::from_state(&s)
        .unpin_item(tc.tenant_id, item_id, tc.user.user_id)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// The signed-in user, or `null` without a session.
#[utoipa::path(
    get,
    path = "/auth/me",
    tag = "auth",
    responses((status = 200, body = Option<CurrentUserDto>)),
)]
pub async fn get_me(
    State(state): State<AppState>,
    client: ClientInfo,
    OptionalAuth(user): OptionalAuth,
) -> AppResult<Json<Option<CurrentUserDto>>> {
    let Some(user) = user else {
        return Ok(Json(None));
    };

    let row = sqlx::query!(
        r#"SELECT u.id, u.email, u.name AS "name!", u.preferences,
                  avatar.public_id AS "avatar_public_id?"
           FROM users u
           LEFT JOIN assets avatar ON avatar.id = u.avatar_id
           WHERE u.id = $1"#,
        user.user_id
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::TokenExpired)?;

    let courses = sqlx::query_as!(
        CourseSelectionDto,
        r#"SELECT subject_id, course_id FROM user_courses WHERE user_id = $1"#,
        user.user_id
    )
    .fetch_all(&state.db);
    let methods = state.auth_server.call::<(), SignInMethods>(
        Method::GET,
        "/auth/sign-in-methods",
        Some(OnBehalf {
            user_id: user.user_id,
            session_id: user.session_id,
            client: &client,
        }),
        None,
    );
    let (courses, methods, superadmin) = tokio::try_join!(
        async { courses.await.map_err(AppError::from) },
        methods,
        is_superadmin(&state.db, user.user_id),
    )?;

    Ok(Json(Some(CurrentUserDto {
        username: row.name,
        avatar_url: row
            .avatar_public_id
            .map(|id| state.cloudinary.image_url(&id, Delivery::Image)),
        id: row.id,
        email: row.email,
        role: if superadmin {
            Role::Superadmin
        } else {
            Role::User
        },
        courses,
        mfa_enabled: methods.two_factor,
        has_password: methods.password,
        preferences: PreferencesDto::from_stored(row.preferences),
    })))
}
