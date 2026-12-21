use super::{
    dto::{
        ClientRegistrationRequest, ClientRegistrationResponse, ConnectedAgentListDto,
        ConsentDecisionDto, ConsentOutcomeDto, ConsentRequestDto, RegistrationErrorDto,
    },
    registration::{self, AUTH_METHOD, GRANT_TYPES, RESPONSE_TYPES},
    service::{AgentClient, AgentService},
};
use crate::{
    common::{
        client::ClientInfo,
        extractors::AuthUser,
        tokens::{AGENT_CLIENT_PREFIX, AGENT_WRITE_SCOPE},
    },
    error::{AppError, AppResult, ErrorBody, ErrorCode, too_many_requests},
    oidc::{
        browser_session::{self, BrowserSession},
        error::no_store,
        reply::Reply,
        service::{OidcService, PendingAuthorization},
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State, rejection::JsonRejection},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use axum_extra::extract::CookieJar;
use serde::Deserialize;
use utoipa::IntoParams;
use uuid::Uuid;

/// The cleanup that removes unconnected registrations runs hourly.
const UNCONNECTED_REGISTRATIONS_RETRY_SECS: i64 = 3600;

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct ConsentPath {
    /// The parked authorization request.
    pub request_id: Uuid,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Path)]
pub struct AgentPath {
    pub client_id: String,
}

/// Dynamic Client Registration (RFC 7591) for AI assistants. Answers in the
/// RFC's own error format, which MCP clients read. Not at `/register`, which
/// is the auth client's sign-up page on the same origin.
#[utoipa::path(
    post,
    path = "/oauth/register",
    tag = "agents",
    request_body = ClientRegistrationRequest,
    responses(
        (status = 201, body = ClientRegistrationResponse),
        (status = 400, body = RegistrationErrorDto),
        (status = 429, body = ErrorBody),
    ),
)]
pub async fn register_client(
    State(state): State<AppState>,
    body: Result<Json<ClientRegistrationRequest>, JsonRejection>,
) -> AppResult<Response> {
    let Ok(Json(request)) = body else {
        return Ok(registration_refused(RegistrationErrorDto {
            error: super::dto::RegistrationErrorCode::InvalidClientMetadata,
            error_description: "The registration is not valid JSON metadata.",
        }));
    };
    let valid = match registration::validate(&request) {
        Ok(valid) => valid,
        Err(refusal) => {
            return Ok(registration_refused(RegistrationErrorDto {
                error: refusal.code,
                error_description: refusal.description,
            }));
        }
    };

    let Some(registered) = AgentService::from_state(&state).register(&valid).await? else {
        return Ok(too_many_requests(
            "Too many assistants are waiting to be connected. Please try again later.".into(),
            ErrorCode::RateLimited,
            UNCONNECTED_REGISTRATIONS_RETRY_SECS,
        ));
    };

    let mut response = (
        StatusCode::CREATED,
        Json(ClientRegistrationResponse {
            client_id: registered.id,
            client_id_issued_at: registered.created_at.timestamp(),
            client_name: valid.name,
            redirect_uris: valid.redirect_uris,
            grant_types: GRANT_TYPES.to_vec(),
            response_types: RESPONSE_TYPES.to_vec(),
            token_endpoint_auth_method: AUTH_METHOD,
        }),
    )
        .into_response();
    no_store(&mut response);
    Ok(response)
}

fn registration_refused(error: RegistrationErrorDto) -> Response {
    (StatusCode::BAD_REQUEST, Json(error)).into_response()
}

/// What an assistant asks for, shown before the user connects it. Answers
/// `AUTH_REQUIRED` when the browser has to sign in first, and 404 once the
/// request expired.
#[utoipa::path(
    get,
    path = "/auth/consent/{request_id}",
    tag = "agents",
    params(ConsentPath),
    responses((status = 200, body = ConsentRequestDto)),
)]
pub async fn get_consent_request(
    State(state): State<AppState>,
    jar: CookieJar,
    Path(path): Path<ConsentPath>,
) -> AppResult<Json<ConsentRequestDto>> {
    let consent = PendingConsent::load(&state, &jar, path.request_id).await?;
    let email = AgentService::from_state(&state)
        .account_email(consent.session.user_id)
        .await?
        .ok_or(AppError::AuthRequired)?;

    Ok(Json(ConsentRequestDto {
        agent_name: consent.agent.name.clone(),
        redirect_host: registration::display_host(&consent.request.redirect_uri),
        write_requested: consent.write_requested(),
        email,
    }))
}

/// Connects the assistant or refuses it, and names where the browser goes:
/// back to the assistant either way.
#[utoipa::path(
    post,
    path = "/auth/consent/{request_id}",
    tag = "agents",
    params(ConsentPath),
    request_body = ConsentDecisionDto,
    responses((status = 200, body = ConsentOutcomeDto)),
)]
pub async fn decide_consent(
    State(state): State<AppState>,
    jar: CookieJar,
    client_info: ClientInfo,
    Path(path): Path<ConsentPath>,
    Json(decision): Json<ConsentDecisionDto>,
) -> AppResult<Json<ConsentOutcomeDto>> {
    let consent = PendingConsent::load(&state, &jar, path.request_id).await?;
    let oidc = OidcService::from_state(&state);

    // Answered once: a second decision finds the request gone.
    if !oidc.forget_parked(consent.request.id).await? {
        return Err(request_expired());
    }

    let reply = Reply::new(
        &state.config.issuer,
        &consent.request.redirect_uri,
        consent.request.state.as_deref(),
    );
    if !decision.allow {
        return Ok(Json(ConsentOutcomeDto {
            redirect_to: reply.error("access_denied"),
        }));
    }

    let may_write = decision.allow_write && consent.write_requested();
    AgentService::from_state(&state)
        .grant(
            consent.session.user_id,
            &consent.agent,
            &consent.request.redirect_uri,
            may_write,
            &client_info,
        )
        .await?;
    let code = oidc.issue_code(&consent.request, &consent.session).await?;

    Ok(Json(ConsentOutcomeDto {
        redirect_to: reply.code(&code),
    }))
}

/// An assistant's authorization request, waiting for the signed-in user.
struct PendingConsent {
    request: PendingAuthorization,
    agent: AgentClient,
    session: BrowserSession,
}

impl PendingConsent {
    async fn load(state: &AppState, jar: &CookieJar, request_id: Uuid) -> AppResult<Self> {
        let request = OidcService::from_state(state)
            .parked(request_id)
            .await?
            .filter(|request| request.client_id.starts_with(AGENT_CLIENT_PREFIX))
            .ok_or_else(request_expired)?;

        // The same rule as resuming a request: one that asked for a fresh
        // sign-in counts only one made after it arrived.
        let session = browser_session::current(&state.db, jar)
            .await?
            .filter(|session| {
                !request.prompt_login || session.authenticated_at >= request.created_at
            })
            .ok_or(AppError::AuthRequired)?;

        let agent = AgentService::from_state(state)
            .find_client(&request.client_id)
            .await?
            .ok_or_else(request_expired)?;

        Ok(Self {
            request,
            agent,
            session,
        })
    }

    fn write_requested(&self) -> bool {
        self.request
            .scope
            .split(' ')
            .any(|scope| scope == AGENT_WRITE_SCOPE)
    }
}

fn request_expired() -> AppError {
    AppError::not_found("The request expired.")
}

#[utoipa::path(
    get,
    path = "/agents",
    tag = "internal",
    responses((status = 200, body = ConnectedAgentListDto)),
)]
pub async fn list_connected_agents(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<ConnectedAgentListDto>> {
    Ok(Json(
        AgentService::from_state(&state)
            .list_connected(user.user_id)
            .await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/agents/{client_id}",
    tag = "internal",
    params(AgentPath),
    responses((status = 204)),
)]
pub async fn disconnect_agent(
    State(state): State<AppState>,
    user: AuthUser,
    client: ClientInfo,
    Path(path): Path<AgentPath>,
) -> AppResult<StatusCode> {
    let disconnected = AgentService::from_state(&state)
        .disconnect(user.user_id, &path.client_id, &client)
        .await?;

    if !disconnected {
        return Err(AppError::not_found("Assistant not connected."));
    }
    Ok(StatusCode::NO_CONTENT)
}
