use super::{
    browser_session,
    client_auth::{self, ClientCredentials},
    clients::{AUTHORIZATION_SCOPES, ClientKind, Clients, OPENID_SCOPE},
    dto::*,
    error::{OAuthError, OAuthErrorCode, no_store},
    pkce,
    reply::Reply,
    service::{OidcService, PendingAuthorization},
};
use crate::{
    auth::token::{LOGOUT, TokenService},
    common::{
        app_build::AppBuild,
        client::ClientInfo,
        tokens::{
            self, ACCESS_TOKEN_TYPE, AGENT_CLIENT_PREFIX, AGENT_READ_SCOPE, AGENT_WRITE_SCOPE,
            AccessClaims, Expected, JWT_TYPE, NATIVE_CLIENT_ID,
        },
    },
    config::Config,
    error::{AppError, AppResult},
    state::AppState,
};
use axum::{
    Form, Json,
    extract::{Query, State, rejection::FormRejection},
    http::{StatusCode, header::AUTHORIZATION},
    response::{IntoResponse, Redirect, Response},
};
use axum_extra::extract::CookieJar;
use chrono::Utc;
use serde::Deserialize;
use url::Url;
use uuid::Uuid;
use validator::Validate;

/// Where the auth client asks the user to sign in for a parked request.
const LOGIN_PAGE: &str = "/login";
/// Where it asks them to sign up instead (`prompt=create`, OpenID Connect
/// Prompt Create 1.0).
const REGISTER_PAGE: &str = "/register";
/// Where the auth client explains a request that cannot be answered to its
/// client, because the client or its redirect URI is unknown.
const ERROR_PAGE: &str = "/error";
/// Where the user decides whether to connect an AI assistant.
const CONSENT_PAGE: &str = "/consent";

/// What an assistant may ask for. The OpenID scopes are accepted and ignored,
/// since assistants get no ID token, and a refresh token always.
const AGENT_SCOPES: &[&str] = &[
    AGENT_READ_SCOPE,
    AGENT_WRITE_SCOPE,
    OPENID_SCOPE,
    "email",
    "offline_access",
];

#[utoipa::path(
    get,
    path = "/.well-known/openid-configuration",
    tag = "oidc",
    responses((status = 200, body = DiscoveryDto)),
)]
pub async fn discovery(State(state): State<AppState>) -> Json<DiscoveryDto> {
    Json(server_metadata(&state.config))
}

/// The same metadata where OAuth clients without OpenID Connect look for it
/// (RFC 8414), as the AI assistants connecting through MCP do.
#[utoipa::path(
    get,
    path = "/.well-known/oauth-authorization-server",
    tag = "oidc",
    responses((status = 200, body = DiscoveryDto)),
)]
pub async fn authorization_server_metadata(State(state): State<AppState>) -> Json<DiscoveryDto> {
    Json(server_metadata(&state.config))
}

fn server_metadata(config: &Config) -> DiscoveryDto {
    let issuer = &config.issuer;
    let endpoint = |path: &str| format!("{issuer}{path}");

    DiscoveryDto {
        issuer: issuer.clone(),
        authorization_endpoint: endpoint("/authorize"),
        token_endpoint: endpoint("/token"),
        revocation_endpoint: endpoint("/revoke"),
        userinfo_endpoint: endpoint("/userinfo"),
        end_session_endpoint: endpoint("/logout"),
        registration_endpoint: endpoint("/oauth/register"),
        jwks_uri: endpoint("/.well-known/jwks.json"),
        scopes_supported: [AUTHORIZATION_SCOPES, &[AGENT_READ_SCOPE, AGENT_WRITE_SCOPE]].concat(),
        response_types_supported: vec!["code"],
        response_modes_supported: vec!["query"],
        grant_types_supported: vec!["authorization_code", "refresh_token", "client_credentials"],
        subject_types_supported: vec!["public"],
        id_token_signing_alg_values_supported: vec!["EdDSA"],
        token_endpoint_auth_methods_supported: vec!["private_key_jwt", "none"],
        token_endpoint_auth_signing_alg_values_supported: vec!["EdDSA"],
        revocation_endpoint_auth_methods_supported: vec!["private_key_jwt", "none"],
        code_challenge_methods_supported: vec![pkce::S256],
        prompt_values_supported: vec!["none", "login", "create"],
        claims_supported: vec![
            "sub",
            "email",
            "email_verified",
            "auth_time",
            "sid",
            "locale",
        ],
        authorization_response_iss_parameter_supported: true,
    }
}

#[utoipa::path(
    get,
    path = "/.well-known/jwks.json",
    tag = "oidc",
    responses((status = 200, body = JwksDto)),
)]
pub async fn jwks(State(state): State<AppState>) -> Json<JwksDto> {
    Json(JwksDto {
        keys: state.config.signing_keys.jwk_set().keys,
    })
}

/// Answers an authorization request with a code right away when the browser
/// is signed in, and parks it for the auth client otherwise.
#[utoipa::path(
    get,
    path = "/authorize",
    tag = "oidc",
    params(AuthorizeQuery),
    responses((status = 303, description = "Redirect to the client or the auth client")),
)]
pub async fn authorize(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<AuthorizeQuery>,
) -> AppResult<Redirect> {
    let clients = Clients::from_config(&state.config);
    // Until the redirect URI is known to belong to the client, nothing may
    // be sent there (RFC 6749 section 4.1.2.1).
    let Some(client) = clients
        .resolve(&state, &query.client_id)
        .await?
        .filter(|client| client.accepts_redirect_uri(&query.redirect_uri))
    else {
        return Ok(to_auth_client(
            &state,
            ERROR_PAGE,
            "reason",
            "unknown_client",
        ));
    };

    // The state may be what is too long, so the refusal does not repeat it.
    if query.validate().is_err() {
        let reply = Reply::new(&state.config.issuer, &query.redirect_uri, None);
        return Ok(Redirect::to(&reply.error("invalid_request")));
    }

    let reply = Reply::new(
        &state.config.issuer,
        &query.redirect_uri,
        query.state.as_deref(),
    );
    let refuse = |error: &str| Ok(Redirect::to(&reply.error(error)));

    if query.response_type.as_deref() != Some("code") {
        return refuse("unsupported_response_type");
    }
    let challenge_ok = query
        .code_challenge
        .as_deref()
        .is_some_and(pkce::is_valid_challenge)
        && query.code_challenge_method.as_deref() == Some(pkce::S256);
    if !challenge_ok {
        return refuse("invalid_request");
    }

    let session = browser_session::current(&state.db, &jar).await?;
    let prompt = query.prompt.as_deref();
    let recent_enough = |authenticated_at: chrono::DateTime<Utc>| {
        query.max_age.is_none_or(|max_age| {
            (Utc::now() - authenticated_at).num_seconds()
                <= i64::try_from(max_age).unwrap_or(i64::MAX)
        })
    };
    let oidc = OidcService::from_state(&state);

    // An assistant never gets a code without the user agreeing to it on the
    // consent page, however recently they signed in.
    if client.is_agent() {
        if !agent_scope_allowed(&query.scope) {
            return refuse("invalid_scope");
        }
        if !query
            .resource
            .as_deref()
            .is_none_or(|resource| is_mcp_resource(&state.config, resource))
        {
            return refuse("invalid_target");
        }
        if prompt == Some("none") {
            return refuse("consent_required");
        }
        let signed_in = session.as_ref().is_some_and(|session| {
            recent_enough(session.authenticated_at) && !matches!(prompt, Some("login" | "create"))
        });
        let id = oidc.park(&query, !signed_in && session.is_some()).await?;
        let page = match prompt {
            _ if signed_in => CONSENT_PAGE,
            Some("create") => REGISTER_PAGE,
            _ => LOGIN_PAGE,
        };
        return Ok(to_auth_client(&state, page, "request", &id.to_string()));
    }

    if !scope_allowed(&query.scope) {
        return refuse("invalid_scope");
    }

    if let Some(session) = &session
        && !matches!(prompt, Some("login" | "create"))
        && recent_enough(session.authenticated_at)
    {
        let request = PendingAuthorization {
            id: Uuid::nil(),
            client_id: client.id.clone(),
            redirect_uri: query.redirect_uri.clone(),
            scope: query.scope.clone(),
            state: query.state.clone(),
            nonce: query.nonce.clone(),
            code_challenge: query.code_challenge.clone().unwrap_or_default(),
            prompt_login: false,
            created_at: Utc::now(),
        };
        let code = oidc.issue_code(&request, session).await?;
        return Ok(Redirect::to(&reply.code(&code)));
    }

    if prompt == Some("none") {
        return refuse("login_required");
    }

    let prompt_login = matches!(prompt, Some("login" | "create")) || session.is_some();
    let id = oidc.park(&query, prompt_login).await?;
    let page = if prompt == Some("create") {
        REGISTER_PAGE
    } else {
        LOGIN_PAGE
    };
    Ok(to_auth_client(&state, page, "request", &id.to_string()))
}

/// Where the auth client sends the browser once the user signed in.
#[utoipa::path(
    get,
    path = "/authorize/resume",
    tag = "oidc",
    params(ResumeQuery),
    responses((status = 303, description = "Redirect to the client or back to the auth client")),
)]
pub async fn resume_authorization(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<ResumeQuery>,
) -> AppResult<Redirect> {
    let oidc = OidcService::from_state(&state);
    let session = browser_session::current(&state.db, &jar).await?;
    let request_id = query.request.to_string();

    let Some(request) = oidc.parked(query.request).await? else {
        return Ok(to_auth_client(
            &state,
            ERROR_PAGE,
            "reason",
            "request_expired",
        ));
    };

    // A request that asked for a fresh sign-in is answered only by one made
    // after it arrived.
    let Some(session) = session
        .filter(|session| !request.prompt_login || session.authenticated_at >= request.created_at)
    else {
        return Ok(to_auth_client(&state, LOGIN_PAGE, "request", &request_id));
    };

    // The code of an assistant is issued once the user agreed to connect it.
    if request.client_id.starts_with(AGENT_CLIENT_PREFIX) {
        return Ok(to_auth_client(&state, CONSENT_PAGE, "request", &request_id));
    }

    if !oidc.forget_parked(request.id).await? {
        return Ok(to_auth_client(
            &state,
            ERROR_PAGE,
            "reason",
            "request_expired",
        ));
    }
    let code = oidc.issue_code(&request, &session).await?;
    let reply = Reply::new(
        &state.config.issuer,
        &request.redirect_uri,
        request.state.as_deref(),
    );

    Ok(Redirect::to(&reply.code(&code)))
}

#[utoipa::path(
    post,
    path = "/token",
    tag = "oidc",
    request_body(content = TokenRequestForm, content_type = "application/x-www-form-urlencoded"),
    responses(
        (status = 200, body = TokenResponseDto),
        (status = 400, body = super::error::OAuthErrorDto),
    ),
)]
pub async fn token(
    State(state): State<AppState>,
    client_info: ClientInfo,
    form: Result<Form<TokenRequestForm>, FormRejection>,
) -> Response {
    let result = async {
        let Form(form) = form.map_err(|_| OAuthError::invalid_request("Malformed request."))?;
        let clients = Clients::from_config(&state.config);
        let client = client_auth::authenticate(
            &state,
            &clients,
            ClientCredentials {
                client_id: form.client_id.as_deref(),
                assertion_type: form.client_assertion_type.as_deref(),
                assertion: form.client_assertion.as_deref(),
            },
        )
        .await?;
        let oidc = OidcService::from_state(&state);

        // An assistant's tokens are for the MCP endpoint, and nothing else.
        if client.is_agent()
            && !form
                .resource
                .as_deref()
                .is_none_or(|resource| is_mcp_resource(&state.config, resource))
        {
            return Err(OAuthError::new(
                OAuthErrorCode::InvalidTarget,
                "Tokens are only issued for the MCP endpoint.",
            ));
        }

        let app = if client.id == NATIVE_CLIENT_ID {
            AppBuild::named(
                form.client_platform.as_deref(),
                form.client_version.as_deref(),
            )
        } else {
            AppBuild::default()
        };

        match form.grant_type.as_str() {
            "authorization_code" => {
                let (Some(code), Some(redirect_uri), Some(verifier)) =
                    (&form.code, &form.redirect_uri, &form.code_verifier)
                else {
                    return Err(OAuthError::invalid_request(
                        "code, redirect_uri and code_verifier are required.",
                    ));
                };
                oidc.redeem_code(&client, code, redirect_uri, verifier, &client_info, &app)
                    .await
            }
            "refresh_token" => {
                let token = form
                    .refresh_token
                    .as_deref()
                    .ok_or(OAuthError::invalid_request("refresh_token is required."))?;
                oidc.refresh(&client, token, &client_info, &app).await
            }
            "client_credentials" => {
                if client.kind != ClientKind::Confidential {
                    return Err(OAuthError::new(
                        OAuthErrorCode::UnauthorizedClient,
                        "Only a confidential client may use this grant.",
                    ));
                }
                let requested = form
                    .scope
                    .clone()
                    .unwrap_or_else(|| client.service_scopes.join(" "));
                let allowed = !requested.is_empty()
                    && requested
                        .split(' ')
                        .all(|scope| client.service_scopes.contains(&scope));
                if !allowed {
                    return Err(OAuthError::new(
                        OAuthErrorCode::InvalidScope,
                        "The scope is not granted to this client.",
                    ));
                }
                Ok(oidc.issue_service_token(&client, &requested)?)
            }
            _ => Err(OAuthError::new(
                OAuthErrorCode::UnsupportedGrantType,
                "The grant type is not supported.",
            )),
        }
    }
    .await;

    match result {
        Ok(tokens) => {
            let mut response = Json(tokens).into_response();
            no_store(&mut response);
            response
        }
        Err(error) => error.into_response(),
    }
}

/// Always answers 200 for a well-formed request: whether the token existed is
/// none of the caller's business (RFC 7009 section 2.2).
#[utoipa::path(
    post,
    path = "/revoke",
    tag = "oidc",
    request_body(content = RevokeForm, content_type = "application/x-www-form-urlencoded"),
    responses((status = 200), (status = 401, body = super::error::OAuthErrorDto)),
)]
pub async fn revoke(
    State(state): State<AppState>,
    form: Result<Form<RevokeForm>, FormRejection>,
) -> Response {
    let result = async {
        let Form(form) = form.map_err(|_| OAuthError::invalid_request("Malformed request."))?;
        let clients = Clients::from_config(&state.config);
        let client = client_auth::authenticate(
            &state,
            &clients,
            ClientCredentials {
                client_id: form.client_id.as_deref(),
                assertion_type: form.client_assertion_type.as_deref(),
                assertion: form.client_assertion.as_deref(),
            },
        )
        .await?;

        let mut tx = state.db.begin().await?;
        TokenService::from_state(&state)
            .revoke_client_family(&mut tx, &form.token, &client.id, LOGOUT)
            .await?;
        tx.commit().await?;
        Ok::<_, OAuthError>(())
    }
    .await;

    match result {
        Ok(()) => StatusCode::OK.into_response(),
        Err(error) => error.into_response(),
    }
}

#[utoipa::path(
    get,
    path = "/userinfo",
    tag = "oidc",
    responses((status = 200, body = UserInfoDto)),
)]
pub async fn userinfo(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> AppResult<Json<UserInfoDto>> {
    let token = headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(AppError::AuthRequired)?;

    let claims: AccessClaims = tokens::verify(
        token,
        &state.own_keys,
        Expected {
            issuer: &state.config.issuer,
            audience: &state.config.api_origin,
            typ: ACCESS_TOKEN_TYPE,
        },
    )
    .map_err(|_| AppError::TokenExpired)?;

    let account = sqlx::query!(
        r#"SELECT email, language FROM accounts WHERE id = $1 AND NOT suspended"#,
        claims.sub
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::TokenExpired)?;

    Ok(Json(UserInfoDto {
        sub: claims.sub,
        email: account.email,
        email_verified: true,
        locale: account.language,
    }))
}

/// The claims of an ID token hint that matter for a logout.
#[derive(Debug, Deserialize)]
struct IdTokenHint {
    aud: String,
    sid: Uuid,
}

/// Ends the browser's session here and the client session the ID token hint
/// names, then sends the browser to where the client asked to go.
#[utoipa::path(
    get,
    path = "/logout",
    tag = "oidc",
    params(LogoutQuery),
    responses((status = 303, description = "Redirect back to the client or the auth client")),
)]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<LogoutQuery>,
) -> AppResult<(CookieJar, Redirect)> {
    let clients = Clients::from_config(&state.config);
    let hint = query.id_token_hint.as_deref().and_then(|token| {
        let aud = query
            .client_id
            .as_deref()
            .or_else(|| unverified_audience(token))?;
        tokens::verify_ignoring_expiry::<IdTokenHint>(
            token,
            &state.own_keys,
            Expected {
                issuer: &state.config.issuer,
                audience: aud,
                typ: JWT_TYPE,
            },
        )
        .ok()
    });

    let mut tx = state.db.begin().await?;
    if let Some(hint) = &hint {
        TokenService::from_state(&state)
            .revoke_family(&mut tx, hint.sid, LOGOUT)
            .await?;
    }
    let jar = browser_session::end(&mut *tx, jar).await?;
    tx.commit().await?;

    // Only a redirect the hint's client registered is followed, so the
    // endpoint cannot be used to send anyone anywhere.
    let target = hint
        .as_ref()
        .and_then(|hint| clients.find(&hint.aud))
        .and_then(|client| client.post_logout_redirect_uri.as_deref())
        .filter(|registered| query.post_logout_redirect_uri.as_deref() == Some(*registered));

    let redirect = match target {
        Some(target) => {
            let mut url = Url::parse(target).map_err(|e| AppError::internal(e.to_string()))?;
            if let Some(state) = &query.state {
                url.query_pairs_mut().append_pair("state", state);
            }
            Redirect::to(url.as_str())
        }
        None => Redirect::to(LOGIN_PAGE),
    };

    Ok((jar, redirect))
}

/// The audience a token claims, read before it is verified to pick what to
/// verify it against. Verification still checks it.
fn unverified_audience(token: &str) -> Option<&'static str> {
    let payload = token.split('.').nth(1)?;
    let bytes = base64::Engine::decode(&base64::prelude::BASE64_URL_SAFE_NO_PAD, payload).ok()?;
    #[derive(Deserialize)]
    struct Audience {
        aud: String,
    }
    let aud = serde_json::from_slice::<Audience>(&bytes).ok()?.aud;
    [
        crate::common::tokens::API_CLIENT_ID,
        crate::common::tokens::NATIVE_CLIENT_ID,
    ]
    .into_iter()
    .find(|client| *client == aud)
}

fn scope_allowed(scope: &str) -> bool {
    let scopes: Vec<&str> = scope.split(' ').filter(|s| !s.is_empty()).collect();
    scopes.contains(&OPENID_SCOPE) && scopes.iter().all(|s| AUTHORIZATION_SCOPES.contains(s))
}

/// An assistant that asks for no scope is asking to read.
fn agent_scope_allowed(scope: &str) -> bool {
    scope
        .split(' ')
        .filter(|s| !s.is_empty())
        .all(|s| AGENT_SCOPES.contains(&s))
}

/// Clients differ on a trailing slash of the resource they name.
fn is_mcp_resource(config: &Config, resource: &str) -> bool {
    resource.trim_end_matches('/') == config.mcp_resource()
}

fn to_auth_client(state: &AppState, page: &str, key: &str, value: &str) -> Redirect {
    let mut url = Url::parse(&state.config.issuer)
        .and_then(|issuer| issuer.join(page))
        .expect("the issuer is a valid URL");
    url.query_pairs_mut().append_pair(key, value);
    Redirect::to(url.as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_authorization_must_ask_for_openid_and_nothing_unknown() {
        assert!(scope_allowed("openid"));
        assert!(scope_allowed("openid email offline_access"));
        assert!(!scope_allowed("email"));
        assert!(!scope_allowed("openid accounts"));
        assert!(!scope_allowed(""));
    }

    #[test]
    fn an_assistant_may_ask_to_read_and_write_and_nothing_else() {
        assert!(agent_scope_allowed(""));
        assert!(agent_scope_allowed(
            "groups:read groups:write offline_access"
        ));
        assert!(agent_scope_allowed("openid groups:read"));
        assert!(!agent_scope_allowed("groups:read accounts"));
        assert!(!agent_scope_allowed("groups:admin"));
    }

    #[test]
    fn the_mcp_endpoint_is_the_only_resource_of_assistants() {
        let config = Config::for_tests();
        let resource = config.mcp_resource();

        assert!(is_mcp_resource(&config, &resource));
        assert!(is_mcp_resource(&config, &format!("{resource}/")));
        assert!(!is_mcp_resource(&config, &config.api_origin));
        assert!(!is_mcp_resource(&config, "https://elsewhere.example/mcp"));
    }
}
