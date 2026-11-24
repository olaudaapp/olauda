//! Client authentication at the token and revocation endpoints.
//!
//! The API proves who it is with a JWT signed by its own key
//! (`private_key_jwt`, RFC 7523). The audience is this server's issuer
//! identifier, as RFC 7523bis requires, so an assertion made for another
//! server can never be replayed here. The native apps and the AI assistants
//! are public clients and only name themselves.

use super::{
    clients::{Client, Clients},
    error::OAuthError,
};
use crate::{
    common::tokens::{
        self, API_CLIENT_ID, CLIENT_ASSERTION_TTL, ClientAssertionClaims, Expected, JWT_TYPE,
        now_secs,
    },
    state::AppState,
};
use chrono::DateTime;

pub const JWT_BEARER_ASSERTION: &str = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";

/// Assertions are made right before they are sent, so one that claims to
/// last much longer than that is refused instead of stored for as long.
const MAX_ASSERTION_LIFETIME_SECS: u64 = 5 * CLIENT_ASSERTION_TTL.as_secs();

#[derive(Debug, Default)]
pub struct ClientCredentials<'a> {
    pub client_id: Option<&'a str>,
    pub assertion_type: Option<&'a str>,
    pub assertion: Option<&'a str>,
}

pub async fn authenticate(
    state: &AppState,
    clients: &Clients,
    credentials: ClientCredentials<'_>,
) -> Result<Client, OAuthError> {
    let Some(assertion) = credentials.assertion else {
        // Without an assertion only a public client may be named.
        let Some(client_id) = credentials.client_id else {
            return Err(OAuthError::invalid_client());
        };
        return clients
            .resolve(state, client_id)
            .await?
            .filter(Client::is_public)
            .ok_or_else(OAuthError::invalid_client);
    };

    if credentials.assertion_type != Some(JWT_BEARER_ASSERTION) {
        return Err(OAuthError::invalid_client());
    }

    let claims: ClientAssertionClaims = tokens::verify(
        assertion,
        &state.config.api_client_keys,
        Expected {
            issuer: API_CLIENT_ID,
            audience: &state.config.issuer,
            typ: JWT_TYPE,
        },
    )
    .map_err(|_| OAuthError::invalid_client())?;

    let named_itself =
        claims.sub == API_CLIENT_ID && credentials.client_id.is_none_or(|id| id == API_CLIENT_ID);
    if !named_itself || claims.exp > now_secs() + MAX_ASSERTION_LIFETIME_SECS {
        return Err(OAuthError::invalid_client());
    }

    remember_assertion(state, &claims).await?;

    clients
        .find(API_CLIENT_ID)
        .cloned()
        .ok_or_else(OAuthError::invalid_client)
}

/// Fails if the assertion was seen before.
async fn remember_assertion(
    state: &AppState,
    claims: &ClientAssertionClaims,
) -> Result<(), OAuthError> {
    let expires_at = i64::try_from(claims.exp)
        .ok()
        .and_then(|exp| DateTime::from_timestamp(exp, 0))
        .ok_or_else(OAuthError::invalid_client)?;

    let fresh = sqlx::query!(
        r#"INSERT INTO client_assertions (jti, client_id, expires_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (jti) DO NOTHING"#,
        claims.jti,
        claims.sub,
        expires_at
    )
    .execute(&state.db)
    .await?
    .rows_affected()
        == 1;

    if fresh {
        Ok(())
    } else {
        tracing::warn!("Replayed client assertion refused");
        Err(OAuthError::invalid_client())
    }
}
