use super::{
    dto::*,
    service::{OAuthIntent, OAuthService},
};
use crate::{
    auth::dto::SignInResultDto,
    common::{
        account::LinkedProviderDto,
        client::ClientInfo,
        extractors::{AuthUser, RecentAuth, ValidatedJson},
    },
    config::OAUTH_PENDING_COOKIE,
    error::AppResult,
    state::AppState,
};
use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
    response::Redirect,
};
use axum_extra::extract::CookieJar;

/// Sends the browser to Google to sign in at the auth client.
#[utoipa::path(
    get,
    path = "/auth/google",
    tag = "oauth",
    params(GoogleSignInQuery),
    responses((status = 307, description = "Redirect to Google")),
)]
pub async fn initiate_google_oauth(
    State(s): State<AppState>,
    jar: CookieJar,
    Query(q): Query<GoogleSignInQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    let (url, state_cookie) = OAuthService::from_state(&s)
        .build_google_auth_url(OAuthIntent::Login { request: q.request })?;
    Ok((jar.add(state_cookie), Redirect::temporary(&url)))
}

/// Where Google sends the browser back; it always redirects onwards, with the
/// outcome in the query.
#[utoipa::path(
    get,
    path = "/auth/google/callback",
    tag = "oauth",
    params(OAuthCallbackQuery),
    responses((status = 307, description = "Redirect onwards")),
)]
pub async fn handle_google_callback(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    Query(q): Query<OAuthCallbackQuery>,
) -> (CookieJar, Redirect) {
    let (new_jar, url) = OAuthService::from_state(&s)
        .handle_callback(
            jar,
            q.code.as_deref(),
            q.state.as_deref(),
            q.error.as_deref(),
            &client,
        )
        .await;

    (new_jar, Redirect::temporary(&url))
}

/// Finishes a Google sign-up the callback could not complete on its own: the
/// user has to accept the terms before an account is created.
#[utoipa::path(
    post,
    path = "/auth/google/signup",
    tag = "oauth",
    request_body = GoogleSignUpDto,
    responses((status = 200, body = SignInResultDto)),
)]
pub async fn sign_up_with_google(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    ValidatedJson(dto): ValidatedJson<GoogleSignUpDto>,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    let svc = OAuthService::from_state(&s);
    let pending = svc.verify_pending_cookie(jar.get(OAUTH_PENDING_COOKIE).map(|c| c.value()))?;

    let (jar, result) = svc
        .sign_up_with_google(jar, &pending, dto.language, &client)
        .await?
        .into_parts();

    Ok((jar.add(svc.clear_pending_cookie()), Json(result)))
}

#[utoipa::path(
    delete,
    path = "/auth/google/unlink",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn unlink_google_account(
    State(s): State<AppState>,
    RecentAuth(user): RecentAuth,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    OAuthService::from_state(&s)
        .unlink_google_account(user.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/auth/providers",
    tag = "internal",
    responses((status = 200, body = Vec<LinkedProviderDto>)),
)]
pub async fn get_linked_providers(
    State(s): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<Vec<LinkedProviderDto>>> {
    Ok(Json(
        OAuthService::from_state(&s)
            .get_linked_providers(user.user_id)
            .await?,
    ))
}
