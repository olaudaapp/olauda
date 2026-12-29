use super::handlers::*;
use crate::{common::rate_limit, state::AppState};
use std::time::Duration;
use utoipa_axum::{router::OpenApiRouter, routes};

/// The pages of account actions at the auth client.
pub fn auth_client_router() -> OpenApiRouter<AppState> {
    // Shares the pace of the password sign-in; the per-account lock bounds
    // guessing by anyone who holds a session.
    let confirm = OpenApiRouter::new()
        .routes(routes!(confirm_with_password))
        .routes(routes!(start_passkey_confirmation))
        .routes(routes!(confirm_with_passkey))
        .routes(routes!(confirm_with_google))
        .routes(routes!(confirm_with_apple))
        .routes(routes!(confirm_second_factor))
        .routes(routes!(change_password))
        .routes(routes!(request_password_setup_code))
        .routes(routes!(set_first_password))
        .routes(routes!(change_email))
        .layer(rate_limit::per_client(30, Duration::from_secs(3)));

    let outgoing_mail = OpenApiRouter::new()
        .routes(routes!(request_email_change_code))
        .layer(rate_limit::outgoing_mail());

    let changes = OpenApiRouter::new()
        .routes(routes!(set_up_two_factor))
        .routes(routes!(turn_on_two_factor))
        .routes(routes!(replace_recovery_codes))
        .routes(routes!(start_passkey_registration))
        .routes(routes!(finish_passkey_registration))
        .routes(routes!(link_google))
        .routes(routes!(link_apple))
        .layer(rate_limit::per_client(10, Duration::from_secs(2)));

    let normal = OpenApiRouter::new()
        .routes(routes!(open_account_action))
        .routes(routes!(get_account_action))
        .routes(routes!(exit_account_action));

    OpenApiRouter::new()
        .merge(confirm)
        .merge(outgoing_mail)
        .merge(changes)
        .merge(normal)
}

/// The API asks for account actions on the user's behalf.
pub fn internal_router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(start_account_action))
}
