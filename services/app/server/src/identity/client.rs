//! The API as a client of the authorization server: it redeems and refreshes
//! the web app's tokens at the token endpoint, and manages accounts through
//! the service API with a token it gets for itself.
//!
//! It always proves who it is with a client assertion signed by its own key
//! (`private_key_jwt`), so no shared secret exists that could leak.

use crate::{
    common::{
        client::ClientInfo,
        error_code::ErrorReply,
        keys::SigningKey,
        tokens::{ACCOUNTS_SCOPE, API_CLIENT_ID, ClientAssertionClaims},
    },
    config::AuthServerConfig,
    error::{AppError, AppResult},
    identity::service_api::{SESSION_HEADER, USER_HEADER},
};
use reqwest::{Method, RequestBuilder, StatusCode, header};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::Mutex;
use uuid::Uuid;

const JWT_BEARER_ASSERTION: &str = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";

/// A service token is fetched again this long before it expires, so a call
/// never leaves with one that expires on the way.
const SERVICE_TOKEN_MARGIN: Duration = Duration::from_secs(30);

/// What the token endpoint answers (RFC 6749 section 5.1).
#[derive(Debug, Deserialize)]
pub struct TokenResponse {
    pub access_token: String,
    pub expires_in: u64,
    pub refresh_token: Option<String>,
    pub id_token: Option<String>,
}

/// Why a refresh bought no new tokens.
#[derive(Debug)]
pub enum RefreshFailure {
    /// The authorization server ended the session: revoked, expired, or the
    /// account was suspended or deleted.
    Ended,
    /// The authorization server could not be asked; the session may well be
    /// fine.
    Unavailable(AppError),
}

/// The user a service call acts for, in the session the request was made in.
#[derive(Debug, Clone, Copy)]
pub struct OnBehalf<'a> {
    pub user_id: Uuid,
    pub session_id: Uuid,
    pub client: &'a ClientInfo,
}

#[derive(Clone)]
pub struct AuthServerClient {
    http: reqwest::Client,
    internal_url: String,
    issuer: String,
    client_key: SigningKey,
    service_token: Arc<Mutex<Option<(String, Instant)>>>,
}

impl AuthServerClient {
    pub fn new(http: reqwest::Client, config: &AuthServerConfig) -> Self {
        Self {
            http,
            internal_url: config.internal_url.clone(),
            issuer: config.issuer.clone(),
            client_key: config.client_key.clone(),
            service_token: Arc::default(),
        }
    }

    fn client_assertion(&self) -> AppResult<String> {
        ClientAssertionClaims::new(API_CLIENT_ID, &self.issuer)
            .sign(&self.client_key)
            .map_err(|e| AppError::internal(format!("Client assertion not signed: {e}")))
    }

    /// A request to the token endpoint for `client`'s session, which the
    /// authorization server records with the client's address and browser,
    /// not the API's, and rate-limits per client.
    async fn token_request(
        &self,
        grant: &[(&str, &str)],
        client: Option<&ClientInfo>,
    ) -> AppResult<reqwest::Response> {
        let assertion = self.client_assertion()?;
        let mut form = vec![
            ("client_id", API_CLIENT_ID),
            ("client_assertion_type", JWT_BEARER_ASSERTION),
            ("client_assertion", assertion.as_str()),
        ];
        form.extend_from_slice(grant);

        let request = self
            .http
            .post(format!("{}/token", self.internal_url))
            .form(&form);
        on_behalf_of(request, client)
            .send()
            .await
            .map_err(unreachable)
    }

    /// Redeems the code a web sign-in came back with.
    pub async fn exchange_code(
        &self,
        code: &str,
        code_verifier: &str,
        redirect_uri: &str,
        client: &ClientInfo,
    ) -> AppResult<TokenResponse> {
        let response = self
            .token_request(
                &[
                    ("grant_type", "authorization_code"),
                    ("code", code),
                    ("code_verifier", code_verifier),
                    ("redirect_uri", redirect_uri),
                ],
                Some(client),
            )
            .await?;

        if !response.status().is_success() {
            tracing::warn!(status = %response.status(), "Authorization code not redeemed");
            return Err(AppError::Unauthorized(
                "The sign-in could not be completed.".into(),
            ));
        }
        response.json().await.map_err(unreachable)
    }

    pub async fn refresh(
        &self,
        refresh_token: &str,
        client: &ClientInfo,
    ) -> Result<TokenResponse, RefreshFailure> {
        let response = self
            .token_request(
                &[
                    ("grant_type", "refresh_token"),
                    ("refresh_token", refresh_token),
                ],
                Some(client),
            )
            .await
            .map_err(RefreshFailure::Unavailable)?;

        match response.status() {
            status if status.is_success() => response
                .json()
                .await
                .map_err(|e| RefreshFailure::Unavailable(unreachable(e))),
            StatusCode::BAD_REQUEST => Err(RefreshFailure::Ended),
            status => Err(RefreshFailure::Unavailable(AppError::internal(format!(
                "Token endpoint answered {status}"
            )))),
        }
    }

    /// Ends the session the refresh token belongs to (RFC 7009).
    pub async fn revoke(&self, refresh_token: &str) -> AppResult<()> {
        let assertion = self.client_assertion()?;
        let response = self
            .http
            .post(format!("{}/revoke", self.internal_url))
            .form(&[
                ("token", refresh_token),
                ("client_id", API_CLIENT_ID),
                ("client_assertion_type", JWT_BEARER_ASSERTION),
                ("client_assertion", assertion.as_str()),
            ])
            .send()
            .await
            .map_err(unreachable)?;

        if !response.status().is_success() {
            return Err(AppError::internal(format!(
                "Revocation answered {}",
                response.status()
            )));
        }
        Ok(())
    }

    /// A token for the service API, reused until shortly before it expires.
    async fn service_token(&self) -> AppResult<String> {
        let mut cached = self.service_token.lock().await;
        if let Some((token, renew_at)) = cached.as_ref()
            && Instant::now() < *renew_at
        {
            return Ok(token.clone());
        }

        let response = self
            .token_request(
                &[
                    ("grant_type", "client_credentials"),
                    ("scope", ACCOUNTS_SCOPE),
                ],
                None,
            )
            .await?;
        if !response.status().is_success() {
            return Err(AppError::internal(format!(
                "Service token refused: {}",
                response.status()
            )));
        }
        let issued: TokenResponse = response.json().await.map_err(unreachable)?;

        let lifetime = Duration::from_secs(issued.expires_in).saturating_sub(SERVICE_TOKEN_MARGIN);
        *cached = Some((issued.access_token.clone(), Instant::now() + lifetime));
        Ok(issued.access_token)
    }

    async fn request(
        &self,
        method: Method,
        path: &str,
        on_behalf: Option<OnBehalf<'_>>,
    ) -> AppResult<RequestBuilder> {
        let token = self.service_token().await?;
        let mut request = self
            .http
            .request(method, format!("{}/internal{path}", self.internal_url))
            .bearer_auth(token);

        if let Some(on_behalf) = on_behalf {
            request = request
                .header(USER_HEADER, on_behalf.user_id.to_string())
                .header(SESSION_HEADER, on_behalf.session_id.to_string());
            request = on_behalf_of(request, Some(on_behalf.client));
        }
        Ok(request)
    }

    /// Reads from the service API for the API itself, on nobody's behalf.
    pub async fn get<R: DeserializeOwned>(&self, path: &str) -> AppResult<R> {
        self.call::<(), R>(Method::GET, path, None, None).await
    }

    /// Deletes through the service API, on nobody's behalf.
    pub async fn delete(&self, path: &str) -> AppResult<()> {
        self.execute::<()>(Method::DELETE, path, None, None).await
    }

    /// Calls the service API and reads its answer.
    pub async fn call<B, R>(
        &self,
        method: Method,
        path: &str,
        on_behalf: Option<OnBehalf<'_>>,
        body: Option<&B>,
    ) -> AppResult<R>
    where
        B: Serialize + ?Sized,
        R: DeserializeOwned,
    {
        let response = self.send(method, path, on_behalf, body).await?;
        response.json().await.map_err(unreachable)
    }

    /// Calls the service API for an answer without a body.
    pub async fn execute<B>(
        &self,
        method: Method,
        path: &str,
        on_behalf: Option<OnBehalf<'_>>,
        body: Option<&B>,
    ) -> AppResult<()>
    where
        B: Serialize + ?Sized,
    {
        self.send(method, path, on_behalf, body).await.map(drop)
    }

    async fn send<B>(
        &self,
        method: Method,
        path: &str,
        on_behalf: Option<OnBehalf<'_>>,
        body: Option<&B>,
    ) -> AppResult<reqwest::Response>
    where
        B: Serialize + ?Sized,
    {
        let mut request = self.request(method, path, on_behalf).await?;
        if let Some(body) = body {
            request = request.json(body);
        }
        let response = request.send().await.map_err(unreachable)?;

        if response.status().is_success() {
            return Ok(response);
        }
        Err(forwarded(response).await)
    }
}

/// Passes on the address and browser of the client a call is made for, as
/// Caddy would for a request that reached the authorization server directly.
fn on_behalf_of(mut request: RequestBuilder, client: Option<&ClientInfo>) -> RequestBuilder {
    let Some(client) = client else {
        return request;
    };
    if let Some(ip) = client.ip {
        request = request.header("x-forwarded-for", ip.to_string());
    }
    if let Some(user_agent) = &client.user_agent {
        request = request.header(header::USER_AGENT, user_agent);
    }
    request
}

/// A failure of the authorization server, passed on with its status and
/// code, so the app explains it as if the API had answered it.
async fn forwarded(response: reqwest::Response) -> AppError {
    let status = response.status();
    // The session behind the call ended there; the app signs the user out as
    // for any ended session.
    if status == StatusCode::UNAUTHORIZED {
        return AppError::TokenExpired;
    }

    let retry_after = response
        .headers()
        .get(header::RETRY_AFTER)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<i64>().ok());

    match response.json::<ErrorReply>().await {
        Ok(mut reply) if status.is_client_error() => {
            reply.retry_after = reply.retry_after.or(retry_after);
            AppError::Forwarded {
                status: axum::http::StatusCode::from_u16(status.as_u16())
                    .unwrap_or(axum::http::StatusCode::BAD_REQUEST),
                reply,
            }
        }
        _ => AppError::internal(format!("The authorization server answered {status}")),
    }
}

fn unreachable(error: reqwest::Error) -> AppError {
    AppError::internal(format!("The authorization server is unreachable: {error}"))
}
