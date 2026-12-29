use super::{
    dto::*,
    provider::Provider,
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
    Form, Json,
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
    params(ProviderSignInQuery),
    responses((status = 307, description = "Redirect to Google")),
)]
pub async fn initiate_google_oauth(
    State(s): State<AppState>,
    jar: CookieJar,
    Query(q): Query<ProviderSignInQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    to_provider(&s, jar, Provider::Google, q)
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
    to_provider(&s, jar, Provider::Apple, q)
}

fn to_provider(
    s: &AppState,
    jar: CookieJar,
    provider: Provider,
    q: ProviderSignInQuery,
) -> AppResult<(CookieJar, Redirect)> {
    let (url, state_cookie) = OAuthService::from_state(s)
        .build_auth_url(provider, OAuthIntent::Login { request: q.request })?;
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
    let (jar, url) = OAuthService::from_state(&s)
        .handle_callback(Provider::Google, jar, &q, &client)
        .await;
    (jar, Redirect::temporary(&url))
}

/// Apple posts its answer from its own site, and a cross-site post brings
/// none of the `SameSite=Lax` cookies the round trip needs. Sent on as a
/// navigation to the same address, the answer arrives with them.
#[utoipa::path(
    post,
    path = "/auth/apple/callback",
    tag = "oauth",
    request_body(content = OAuthCallbackQuery, content_type = "application/x-www-form-urlencoded"),
    responses((status = 303, description = "Redirect to the callback as a navigation")),
)]
pub async fn receive_apple_answer(
    State(s): State<AppState>,
    Form(answer): Form<OAuthCallbackQuery>,
) -> Redirect {
    let mut query = url::form_urlencoded::Serializer::new(String::new());
    for (key, value) in [
        ("code", &answer.code),
        ("state", &answer.state),
        ("error", &answer.error),
    ] {
        if let Some(value) = value {
            query.append_pair(key, value);
        }
    }
    Redirect::to(&format!(
        "{}?{}",
        s.config.oauth_redirect_uri(Provider::Apple),
        query.finish()
    ))
}

/// Where Apple's answer arrives as a navigation; it always redirects onwards,
/// with the outcome in the query.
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
    let (jar, url) = OAuthService::from_state(&s)
        .handle_callback(Provider::Apple, jar, &q, &client)
        .await;
    (jar, Redirect::temporary(&url))
}

/// The sign-up a callback left waiting for the terms, so the user sees which
/// address it is for. It is never part of the redirect: addresses would end up
/// in browser histories and logs.
#[utoipa::path(
    get,
    path = "/auth/pending-signup",
    tag = "oauth",
    responses((status = 200, body = PendingProviderSignUpDto)),
)]
pub async fn get_pending_sign_up(
    State(s): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<PendingProviderSignUpDto>> {
    let pending = OAuthService::from_state(&s)
        .pending_sign_up(jar.get(OAUTH_PENDING_COOKIE).map(|c| c.value()))?;

    Ok(Json(pending.into()))
}

/// Finishes a Google sign-up the callback could not complete on its own: the
/// user has to accept the terms before an account is created.
#[utoipa::path(
    post,
    path = "/auth/google/signup",
    tag = "oauth",
    request_body = ProviderSignUpDto,
    responses((status = 200, body = SignInResultDto)),
)]
pub async fn sign_up_with_google(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    ValidatedJson(dto): ValidatedJson<ProviderSignUpDto>,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    sign_up(&s, Provider::Google, &client, jar, dto).await
}

/// Finishes an Apple sign-up, as for Google.
#[utoipa::path(
    post,
    path = "/auth/apple/signup",
    tag = "oauth",
    request_body = ProviderSignUpDto,
    responses((status = 200, body = SignInResultDto)),
)]
pub async fn sign_up_with_apple(
    State(s): State<AppState>,
    client: ClientInfo,
    jar: CookieJar,
    ValidatedJson(dto): ValidatedJson<ProviderSignUpDto>,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    sign_up(&s, Provider::Apple, &client, jar, dto).await
}

async fn sign_up(
    s: &AppState,
    provider: Provider,
    client: &ClientInfo,
    jar: CookieJar,
    dto: ProviderSignUpDto,
) -> AppResult<(CookieJar, Json<SignInResultDto>)> {
    let svc = OAuthService::from_state(s);
    let pending =
        svc.verify_pending_cookie(jar.get(OAUTH_PENDING_COOKIE).map(|c| c.value()), provider)?;

    let (jar, result) = svc
        .sign_up(jar, &pending, dto.language, client)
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
        .unlink(Provider::Google, user.user_id, &client)
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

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
        .unlink(Provider::Apple, user.user_id, &client)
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

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{http::header, response::IntoResponse};

    #[tokio::test]
    async fn apples_answer_goes_on_as_a_navigation_to_the_same_callback() {
        let state = AppState::for_tests();
        let answer = OAuthCallbackQuery {
            code: Some("c0de".into()),
            state: Some("st&te".into()),
            error: None,
        };

        let response = receive_apple_answer(State(state.clone()), Form(answer))
            .await
            .into_response();

        assert_eq!(response.status(), StatusCode::SEE_OTHER);
        assert_eq!(
            response.headers()[header::LOCATION],
            format!(
                "{}/auth/apple/callback?code=c0de&state=st%26te",
                state.config.issuer
            )
        );
    }
}
