use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_sign_in_methods))
        .routes(routes!(remove_password))
        .routes(routes!(logout_all))
        .routes(routes!(logout_all_others))
        .routes(routes!(list_sessions))
        .routes(routes!(revoke_session))
        .routes(routes!(delete_me))
        .routes(routes!(get_mfa_status))
        .routes(routes!(deactivate_mfa))
        .routes(routes!(list_passkeys))
        .routes(routes!(rename_passkey, remove_passkey))
        .routes(routes!(unlink_google_account))
        .routes(routes!(unlink_apple_account))
        .routes(routes!(get_linked_providers))
        .routes(routes!(start_account_action))
        .routes(routes!(list_connected_agents))
        .routes(routes!(disconnect_agent))
}
