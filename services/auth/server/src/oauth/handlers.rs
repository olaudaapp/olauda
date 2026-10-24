use super::{
    dto::*,
    provider::IdentityProvider,
    service::{OAuthIntent, OAuthService, apple_callback_location},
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
    Form, Json,
    extract::{Query, State},
    http::StatusCode,
    response::Redirect,
};
use axum_extra::extract::CookieJar;
use uuid::Uuid;

/// Sends the browser to Google to sign in at the auth client.
#[utoipa::path(
    get,
    path = "/auth/google",
    tag = "oauth",
    params(ProviderSignInQuery),
    responses((status = 307, description = "Redirect to Google")),
)]
pub async fn initiate_google_oauth(
    State(s): State<AppState>,
    jar: CookieJar,
    Query(q): Query<ProviderSignInQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    to_provider(&s, jar, IdentityProvider::Google, q.request)
}

/// Sends the browser to Apple to sign in at the auth client.
#[utoipa::path(
    get,
    path = "/auth/apple",
    tag = "oauth",
    params(ProviderSignInQuery),
    responses((status = 307, description = "Redirect to Apple")),
)]
pub async fn initiate_apple_oauth(
    State(s): State<AppState>,
    jar: CookieJar,
    Query(q): Query<ProviderSignInQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    to_provider(&s, jar, IdentityProvider::Apple, q.request)
}

fn to_provider(
    s: &AppState,
    jar: CookieJar,
    provider: IdentityProvider,
    request: Option<Uuid>,
) -> AppResult<(CookieJar, Redirect)> {
    let (url, state_cookie) =
        OAuthService::from_state(s).build_auth_url(provider, OAuthIntent::Login { request })?;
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
    callback(&s, IdentityProvider::Google, &client, jar, &q).await
}

/// Where Apple's answer arrives once it is a plain navigation; it always
/// redirects onwards, with the outcome in the query.
#[utoipa::path(
    get,
    path = "/auth/apple/callback",
    tag = "oauth",
    params(OAuthCallbackQuery),
    responses((status = 307, description = "Redirect onwards")),
)]
pub async fn handle_apple_callback(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    Query(q): Query<OAuthCallbackQuery>,
) -> (CookieJar, Redirect) {
    callback(&s, IdentityProvider::Apple, &client, jar, &q).await
}

async fn callback(
    s: &AppState,
    provider: IdentityProvider,
    client: &ClientInfo,
    jar: CookieJar,
    q: &OAuthCallbackQuery,
) -> (CookieJar, Redirect) {
    let (new_jar, url) = OAuthService::from_state(s)
        .handle_callback(
            provider,
            jar,
            q.code.as_deref(),
            q.state.as_deref(),
            q.error.as_deref(),
            client,
        )
        .await;

    (new_jar, Redirect::temporary(&url))
}

/// Where Apple posts its answer from its own origin. It reads no cookie and
/// changes nothing: it only sends the browser on to the callback.
#[utoipa::path(
    post,
    path = "/auth/apple/callback",
    tag = "oauth",
    request_body(content = AppleAnswerForm, content_type = "application/x-www-form-urlencoded"),
    responses((status = 303, description = "Redirect to the callback")),
)]
pub async fn receive_apple_answer(Form(answer): Form<AppleAnswerForm>) -> Redirect {
    Redirect::to(&apple_callback_location(&answer))
}

/// Finishes a sign-up with Google or Apple that the callback could not
/// complete on its own: the user has to accept the terms before an account is
/// created.
#[utoipa::path(
    post,
    path = "/auth/providers/signup",
    tag = "oauth",
    request_body = ProviderSignUpDto,
    responses((status = 200, body = SignInResultDto)),
)]
pub async fn sign_up_with_provider(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    ValidatedJson(dto): ValidatedJson<ProviderSignUpDto>,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    let svc = OAuthService::from_state(&s);
    let pending = svc.verify_pending_cookie(jar.get(OAUTH_PENDING_COOKIE).map(|c| c.value()))?;

    let (jar, result) = svc
        .sign_up_with_provider(jar, &pending, dto.language, &client)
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
        .unlink(IdentityProvider::Google, user.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

/// Also revokes the link at Apple.
#[utoipa::path(
    delete,
    path = "/auth/apple/unlink",
    tag = "internal",
    responses((status = 204)),
)]
pub async fn unlink_apple_account(
    State(s): State<AppState>,
    RecentAuth(user): RecentAuth,
    client: ClientInfo,
) -> AppResult<StatusCode> {
    OAuthService::from_state(&s)
        .unlink(IdentityProvider::Apple, user.user_id, &client)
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
