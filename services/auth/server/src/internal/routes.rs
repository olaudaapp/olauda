use super::handlers::*;
use crate::state::AppState;
use utoipa_axum::{router::OpenApiRouter, routes};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(get_profile))
        .routes(routes!(set_language))
        .routes(routes!(get_credentials_export))
        .routes(routes!(suspend_account, lift_suspension))
        .routes(routes!(delete_account_by_admin))
        .routes(routes!(reset_two_factor))
        .routes(routes!(list_account_sessions, end_account_sessions))
        .routes(routes!(end_account_session))
        .routes(routes!(get_account_sign_in))
        .routes(routes!(get_security_stats))
        .routes(routes!(get_sign_in_days))
        .routes(routes!(set_access_controls))
        .routes(routes!(search_events))
        .routes(routes!(get_job_backlog))
        .routes(routes!(send_alert_emails))
        .routes(routes!(get_security_anomalies))
        .routes(routes!(get_database_stats))
}
