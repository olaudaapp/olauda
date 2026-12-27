use crate::{auth::token::IssuedTokens, common::tokens::ACCESS_TOKEN_TTL};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// An authorization request (RFC 6749 section 4.1.1, RFC 7636, OIDC Core
/// section 3.1.2.1).
///
/// The request is stored until the user signed in, so the values the client
/// chooses are bounded: no request can make the server store more than a few
/// kilobytes. Clients send random values far shorter than these bounds, and
/// the scopes this server knows fit many times over.
#[derive(Debug, Deserialize, IntoParams, Validate)]
#[into_params(parameter_in = Query)]
pub struct AuthorizeQuery {
    pub response_type: Option<String>,
    pub client_id: String,
    pub redirect_uri: String,
    #[serde(default)]
    #[param(max_length = 256)]
    #[validate(length(max = 256))]
    pub scope: String,
    #[param(max_length = 512)]
    #[validate(length(max = 512))]
    pub state: Option<String>,
    #[param(max_length = 512)]
    #[validate(length(max = 512))]
    pub nonce: Option<String>,
    pub code_challenge: Option<String>,
    pub code_challenge_method: Option<String>,
    /// `none`, `login` or `create`.
    pub prompt: Option<String>,
    /// Seconds a previous sign-in may be old to count.
    pub max_age: Option<u64>,
    /// What the token is for (RFC 8707); assistants name the MCP endpoint.
    pub resource: Option<String>,
}

/// Continues an authorization request after the user signed in.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ResumeQuery {
    pub request: Uuid,
}

/// A token request (RFC 6749 sections 4.1.3, 4.4.2 and 6), with the client
/// authentication of RFC 7523 section 2.2.
#[derive(Debug, Deserialize, ToSchema)]
pub struct TokenRequestForm {
    pub grant_type: String,
    pub code: Option<String>,
    pub redirect_uri: Option<String>,
    pub code_verifier: Option<String>,
    pub refresh_token: Option<String>,
    pub scope: Option<String>,
    /// What the token is for (RFC 8707); assistants name the MCP endpoint.
    pub resource: Option<String>,
    pub client_id: Option<String>,
    pub client_assertion_type: Option<String>,
    pub client_assertion: Option<String>,
    // Not headers, as the native apps send the API: those would take a CORS
    // preflight here, which an older server refuses, while it ignores a
    // parameter it does not know (RFC 6749 section 3.2).
    /// The native app that asks, `ios` or `android`; shown with its session.
    pub client_platform: Option<String>,
    /// That app's version, `YYYY.MMDD.N`.
    pub client_version: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TokenResponseDto {
    pub access_token: String,
    pub token_type: &'static str,
    /// Seconds until the access token expires.
    pub expires_in: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refresh_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scope: Option<String>,
}

impl TokenResponseDto {
    pub fn new(issued: IssuedTokens, id_token: Option<String>, scope: String) -> Self {
        Self {
            access_token: issued.access_token,
            token_type: "Bearer",
            expires_in: ACCESS_TOKEN_TTL.as_secs(),
            refresh_token: Some(issued.refresh_token),
            id_token,
            scope: (!scope.is_empty()).then_some(scope),
        }
    }
}

/// A revocation request (RFC 7009 section 2.1).
#[derive(Debug, Deserialize, ToSchema)]
pub struct RevokeForm {
    pub token: String,
    pub client_id: Option<String>,
    pub client_assertion_type: Option<String>,
    pub client_assertion: Option<String>,
}

/// OIDC Core section 5.3.2.
#[derive(Debug, Serialize, ToSchema)]
pub struct UserInfoDto {
    pub sub: Uuid,
    pub email: String,
    pub email_verified: bool,
    pub locale: String,
}

/// RP-initiated logout (OpenID Connect RP-Initiated Logout 1.0 section 2).
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct LogoutQuery {
    pub id_token_hint: Option<String>,
    pub client_id: Option<String>,
    pub post_logout_redirect_uri: Option<String>,
    pub state: Option<String>,
}

/// OpenID Provider Metadata (OIDC Discovery section 3), also served as
/// authorization server metadata (RFC 8414).
#[derive(Debug, Serialize, ToSchema)]
pub struct DiscoveryDto {
    pub issuer: String,
    pub authorization_endpoint: String,
    pub token_endpoint: String,
    pub revocation_endpoint: String,
    pub userinfo_endpoint: String,
    pub end_session_endpoint: String,
    /// Where AI assistants register themselves (RFC 7591).
    pub registration_endpoint: String,
    pub jwks_uri: String,
    pub scopes_supported: Vec<&'static str>,
    pub response_types_supported: Vec<&'static str>,
    pub response_modes_supported: Vec<&'static str>,
    pub grant_types_supported: Vec<&'static str>,
    pub subject_types_supported: Vec<&'static str>,
    pub id_token_signing_alg_values_supported: Vec<&'static str>,
    pub token_endpoint_auth_methods_supported: Vec<&'static str>,
    pub token_endpoint_auth_signing_alg_values_supported: Vec<&'static str>,
    pub revocation_endpoint_auth_methods_supported: Vec<&'static str>,
    pub code_challenge_methods_supported: Vec<&'static str>,
    pub prompt_values_supported: Vec<&'static str>,
    pub claims_supported: Vec<&'static str>,
    pub authorization_response_iss_parameter_supported: bool,
}

/// The public signing keys (RFC 7517 section 5).
#[derive(Debug, Serialize, ToSchema)]
pub struct JwksDto {
    #[schema(value_type = Vec<Object>)]
    pub keys: Vec<jsonwebtoken::jwk::Jwk>,
}
