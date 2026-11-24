//! The tokens this server issues, and the checks it verifies them with.
//!
//! A verifier pins the algorithm, the issuer, the audience and the token type,
//! so neither a token meant for another audience nor an ID token can stand in
//! for an access token (RFC 9068, RFC 8725).

use crate::common::keys::VerificationKeys;
use jsonwebtoken::{Algorithm, Validation, decode, decode_header};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use thiserror::Error;
use uuid::Uuid;

/// RFC 9068 type of access tokens, set in the JOSE header.
pub const ACCESS_TOKEN_TYPE: &str = "at+jwt";
/// Type of ID tokens and client assertions.
pub const JWT_TYPE: &str = "JWT";

/// Short, because the API never asks the authorization server whether a token
/// was revoked: a revoked session ends at the latest when its token expires.
pub const ACCESS_TOKEN_TTL: Duration = Duration::from_secs(5 * 60);
pub const CLIENT_ASSERTION_TTL: Duration = Duration::from_secs(60);

/// Issuer and verifier run on clocks that are synchronized, but not on one.
const CLOCK_LEEWAY_SECS: u64 = 30;

/// The API: the web app's backend and the only confidential client.
pub const API_CLIENT_ID: &str = "olauda-api";
/// The iOS and Android apps, which sign in with PKCE and hold no secret.
pub const NATIVE_CLIENT_ID: &str = "olauda-native";
/// Lets the API manage accounts through the authorization server's service
/// API.
pub const ACCOUNTS_SCOPE: &str = "accounts";

/// The clients fixed in code. Every other client is an AI assistant that
/// registered itself, whose id starts with [`AGENT_CLIENT_PREFIX`].
pub const FIRST_PARTY_CLIENT_IDS: [&str; 2] = [API_CLIENT_ID, NATIVE_CLIENT_ID];
pub const AGENT_CLIENT_PREFIX: &str = "agent-";

/// An assistant may read the user's groups: what connecting it means.
pub const AGENT_READ_SCOPE: &str = "groups:read";
/// An assistant may also change things in them, if the user agreed to it.
pub const AGENT_WRITE_SCOPE: &str = "groups:write";

/// The scope an assistant's tokens carry for what the user granted it.
pub fn agent_scope(may_write: bool) -> String {
    if may_write {
        format!("{AGENT_READ_SCOPE} {AGENT_WRITE_SCOPE}")
    } else {
        AGENT_READ_SCOPE.to_owned()
    }
}

pub fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// An access token for the API, as RFC 9068 profiles it, plus the session
/// (`sid`) it was issued in and when the user last proved who they are
/// (`auth_time`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessClaims {
    pub iss: String,
    pub sub: Uuid,
    pub aud: String,
    pub exp: u64,
    pub iat: u64,
    pub jti: Uuid,
    pub client_id: String,
    pub sid: Uuid,
    pub email: String,
    pub auth_time: i64,
}

/// An access token of an AI assistant, for the API's MCP endpoint only: its
/// audience is that endpoint (RFC 8707), so the API's other routes refuse it,
/// and its scope says what the user granted.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentAccessClaims {
    pub iss: String,
    pub sub: Uuid,
    pub aud: String,
    pub exp: u64,
    pub iat: u64,
    pub jti: Uuid,
    pub client_id: String,
    pub sid: Uuid,
    pub email: String,
    pub auth_time: i64,
    pub scope: String,
}

/// An access token for the authorization server's own service API, issued
/// to a client for itself (client credentials, RFC 6749 section 4.4).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceClaims {
    pub iss: String,
    pub sub: String,
    pub aud: String,
    pub exp: u64,
    pub iat: u64,
    pub jti: Uuid,
    pub client_id: String,
    pub scope: String,
}

impl ServiceClaims {
    pub fn has_scope(&self, scope: &str) -> bool {
        self.scope.split(' ').any(|granted| granted == scope)
    }
}

/// How a confidential client proves who it is at the token endpoint
/// (`private_key_jwt`, RFC 7523 and OIDC Core section 9).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientAssertionClaims {
    pub iss: String,
    pub sub: String,
    pub aud: String,
    pub exp: u64,
    pub iat: u64,
    pub jti: Uuid,
}

/// What a token has to say about itself to be accepted.
#[derive(Debug, Clone, Copy)]
pub struct Expected<'a> {
    pub issuer: &'a str,
    pub audience: &'a str,
    pub typ: &'a str,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum TokenError {
    #[error("the token is malformed")]
    Malformed,
    /// Signed with a key the verifier does not know (yet).
    #[error("the token names an unknown key")]
    UnknownKey(String),
    #[error("the token is expired or not meant for this verifier")]
    Rejected,
}

pub fn verify<C: DeserializeOwned>(
    token: &str,
    keys: &VerificationKeys,
    expected: Expected<'_>,
) -> Result<C, TokenError> {
    verify_with(token, keys, expected, true)
}

/// For a token that names something rather than grants anything, such as the
/// ID token hint of a logout, which is often presented long after it expired.
pub fn verify_ignoring_expiry<C: DeserializeOwned>(
    token: &str,
    keys: &VerificationKeys,
    expected: Expected<'_>,
) -> Result<C, TokenError> {
    verify_with(token, keys, expected, false)
}

fn verify_with<C: DeserializeOwned>(
    token: &str,
    keys: &VerificationKeys,
    expected: Expected<'_>,
    check_expiry: bool,
) -> Result<C, TokenError> {
    let header = decode_header(token).map_err(|_| TokenError::Malformed)?;
    if header.alg != Algorithm::EdDSA || header.typ.as_deref() != Some(expected.typ) {
        return Err(TokenError::Rejected);
    }
    let kid = header.kid.ok_or(TokenError::Malformed)?;
    let key = keys.get(&kid).ok_or(TokenError::UnknownKey(kid))?;

    let mut validation = Validation::new(Algorithm::EdDSA);
    validation.set_issuer(&[expected.issuer]);
    validation.set_audience(&[expected.audience]);
    validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    validation.leeway = CLOCK_LEEWAY_SECS;
    validation.validate_exp = check_expiry;

    decode::<C>(token, key, &validation)
        .map(|data| data.claims)
        .map_err(|_| TokenError::Rejected)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::keys::SigningKeys;

    const KEY: &str = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIH7WPnZaHtVI9T9NzJ4n7FZ4JaIJd0hsuZkZfc5hafM/
-----END PRIVATE KEY-----";
    const OTHER_KEY: &str = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIPNB/+gttRo42pj/B1yTUBKxelbFQBzcl5RlPO6wfUCi
-----END PRIVATE KEY-----";

    const ISSUER: &str = "https://auth.example.com";
    const AUDIENCE: &str = "https://api.example.com";

    const EXPECTED: Expected<'static> = Expected {
        issuer: ISSUER,
        audience: AUDIENCE,
        typ: ACCESS_TOKEN_TYPE,
    };

    fn claims(exp: u64) -> AccessClaims {
        AccessClaims {
            iss: ISSUER.to_owned(),
            sub: Uuid::new_v4(),
            aud: AUDIENCE.to_owned(),
            exp,
            iat: now_secs(),
            jti: Uuid::new_v4(),
            client_id: NATIVE_CLIENT_ID.to_owned(),
            sid: Uuid::new_v4(),
            email: "user@example.com".to_owned(),
            auth_time: 1_800_000_000,
        }
    }

    fn keys(pem: &str) -> SigningKeys {
        SigningKeys::from_pem_list(pem).unwrap()
    }

    #[test]
    fn an_access_token_verifies_with_the_published_keys() {
        let keys = keys(KEY);
        let issued = claims(now_secs() + 60);
        let token = keys.active().sign(ACCESS_TOKEN_TYPE, &issued).unwrap();

        let verified: AccessClaims = verify(&token, &keys.verification_keys(), EXPECTED).unwrap();
        assert_eq!(verified.sub, issued.sub);
        assert_eq!(verified.auth_time, issued.auth_time);
    }

    #[test]
    fn a_token_of_another_type_is_rejected() {
        let keys = keys(KEY);
        let token = keys
            .active()
            .sign(JWT_TYPE, &claims(now_secs() + 60))
            .unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &keys.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn a_token_for_another_audience_is_rejected() {
        let keys = keys(KEY);
        let mut issued = claims(now_secs() + 60);
        issued.aud = "https://elsewhere.example.com".to_owned();
        let token = keys.active().sign(ACCESS_TOKEN_TYPE, &issued).unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &keys.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn an_expired_token_is_rejected() {
        let keys = keys(KEY);
        let token = keys
            .active()
            .sign(
                ACCESS_TOKEN_TYPE,
                &claims(now_secs() - CLOCK_LEEWAY_SECS - 1),
            )
            .unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &keys.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn an_expired_hint_still_names_its_subject() {
        let keys = keys(KEY);
        let issued = claims(now_secs() - 3600);
        let token = keys.active().sign(ACCESS_TOKEN_TYPE, &issued).unwrap();

        let named: AccessClaims =
            verify_ignoring_expiry(&token, &keys.verification_keys(), EXPECTED).unwrap();
        assert_eq!(named.sub, issued.sub);
    }

    #[test]
    fn a_token_signed_by_an_unknown_key_names_it() {
        let signer = keys(OTHER_KEY);
        let token = signer
            .active()
            .sign(ACCESS_TOKEN_TYPE, &claims(now_secs() + 60))
            .unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &keys(KEY).verification_keys(), EXPECTED).unwrap_err(),
            TokenError::UnknownKey(signer.active().kid().to_owned())
        );
    }

    #[test]
    fn a_service_token_grants_only_its_scopes() {
        let claims = ServiceClaims {
            iss: ISSUER.to_owned(),
            sub: API_CLIENT_ID.to_owned(),
            aud: ISSUER.to_owned(),
            exp: now_secs() + 60,
            iat: now_secs(),
            jti: Uuid::new_v4(),
            client_id: API_CLIENT_ID.to_owned(),
            scope: format!("openid {ACCOUNTS_SCOPE}"),
        };

        assert!(claims.has_scope(ACCOUNTS_SCOPE));
        assert!(!claims.has_scope("account"));
    }
}
