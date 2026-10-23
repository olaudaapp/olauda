use super::{archive, dto::DataArchive, service::DataExportService};
use crate::{
    common::{client::ClientInfo, extractors::AuthUser},
    error::AppResult,
    identity::client::OnBehalf,
    state::AppState,
};
use axum::{
    extract::State,
    http::header::{CACHE_CONTROL, CONTENT_DISPOSITION, CONTENT_TYPE},
    response::IntoResponse,
};
use reqwest::Method;
use shared::service::CredentialsExport;

/// A ZIP of everything stored about the account. It needs a recent sign-in,
/// as a stolen session must not be enough to take it; the authorization
/// server, which knows when the user last confirmed who they are, checks.
#[utoipa::path(
    get,
    path = "/user/data-export",
    tag = "user",
    responses((
        status = 200,
        description = "The archive",
        content_type = "application/zip",
        body = DataArchive,
    )),
)]
pub async fn export_data(
    State(s): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
) -> AppResult<impl IntoResponse> {
    let svc = DataExportService::from_state(&s);

    let credentials: CredentialsExport = s
        .auth_server
        .call::<(), _>(
            Method::GET,
            "/auth/export",
            Some(OnBehalf {
                user_id: user.user_id,
                session_id: user.session_id,
                client: &client,
            }),
            None,
        )
        .await?;
    let export = svc.collect(user.user_id, credentials).await?;
    let file_name = archive::file_name(export.exported_at);
    let bytes = archive::build(export).await?;

    svc.log_export(user.user_id, &client).await?;

    Ok((
        [
            (CONTENT_TYPE, "application/zip".to_owned()),
            (
                CONTENT_DISPOSITION,
                format!("attachment; filename=\"{file_name}\""),
            ),
            (CACHE_CONTROL, "no-store".to_owned()),
        ],
        bytes,
    ))
}
