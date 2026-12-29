use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use axum::extract::DefaultBodyLimit;
use utoipa_axum::{
    router::{OpenApiRouter, UtoipaMethodRouterExt},
    routes,
};

/// A whole timetable is replaced at once. Its 250 lessons at most, each with
/// three ids and a room name of up to 100 characters, stay well below this.
const SCHEDULE_BODY_LIMIT_BYTES: usize = 256 * 1024;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(create_group).layer(rate_limit::group_creation()))
        .routes(routes!(get_groups_status))
        .routes(routes!(get_invite))
        .routes(routes!(get_invite_link_preview))
        .routes(routes!(accept_invite).layer(rate_limit::per_visit()))
        .routes(routes!(create_join_request).layer(rate_limit::join_requests()))
        .routes(routes!(get_join_request))
        .routes(routes!(get_join_request_link_preview))
        .routes(routes!(allow_join_request).layer(rate_limit::content_creation()))
        .routes(routes!(accept_join_request).layer(rate_limit::per_visit()))
}

/// Mounted under `/groups/{group_id}` behind the tenant middleware.
pub fn group_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_group, delete_group))
        .routes(routes!(record_visit))
        .routes(routes!(leave_group))
        .routes(routes!(get_members))
        .routes(routes!(create_invite).layer(rate_limit::content_creation()))
        .routes(routes!(get_banned_users))
        .routes(routes!(revert_ban))
        .routes(routes!(get_invites))
        .routes(routes!(ensure_shared_invite).layer(rate_limit::content_creation()))
        .routes(routes!(revoke_invite))
        .routes(routes!(change_member_role))
        .routes(routes!(mute_member, unmute_member))
        .routes(routes!(remove_member))
        .routes(routes!(transfer_ownership))
        .routes(routes!(update_group_settings))
        .routes(routes!(get_permissions, update_permissions))
        .routes(routes!(get_subjects_admin))
        .routes(routes!(create_subject).layer(rate_limit::content_creation()))
        .routes(routes!(update_subject, delete_subject))
        .routes(routes!(create_course).layer(rate_limit::content_creation()))
        .routes(routes!(update_course, delete_course))
        .routes(routes!(get_timetables_admin))
        .routes(routes!(move_timetable, delete_timetable))
        .routes(routes!(get_schedule_admin))
        .routes(
            routes!(replace_schedule_admin).layer(DefaultBodyLimit::max(SCHEDULE_BODY_LIMIT_BYTES)),
        )
        .routes(routes!(save_schedule_times))
        .routes(routes!(save_ab_weeks))
        .routes(routes!(get_schedule_subs_admin))
        .routes(routes!(save_schedule_sub).layer(rate_limit::content_creation()))
        .routes(routes!(delete_schedule_sub))
}
