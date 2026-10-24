//! The tokens the authorization server issues and every verifier's checks.
//!
//! A verifier pins the algorithm, the issuer, the audience and the token type,
//! so neither a token meant for another audience nor an ID token can stand in
//! for an access token (RFC 9068, RFC 8725).

use crate::keys::{KeyError, SigningKey, VerificationKeys};
use chrono::{DateTime, Utc};
use jsonwebtoken::{Algorithm, Validation, decode, decode_header};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use thiserror::Error;
use uuid::Uuid;

/// RFC 9068 type of access tokens, set in the JOSE header.
pub const ACCESS_TOKEN_TYPE: &str = "at+jwt";
/// Type of ID tokens and client assertions.
pub const JWT_TYPE: &str = "JWT";
/// Type of the notices in which the authorization server tells the API about
/// sessions that started or ended. A type of its own, so no other token the
/// API accepts can pass for one.
pub const SESSION_NOTICE_TYPE: &str = "session-notice+jwt";

/// Short, because the API never asks the authorization server whether a token
/// was revoked: a revoked session ends at the latest when its token expires.
pub const ACCESS_TOKEN_TTL: Duration = Duration::from_secs(5 * 60);
pub const CLIENT_ASSERTION_TTL: Duration = Duration::from_secs(60);
pub const SESSION_NOTICE_TTL: Duration = Duration::from_secs(60);

/// Issuer and verifier run on clocks that are synchronized, but not on one.
const CLOCK_LEEWAY_SECS: u64 = 30;

/// The API: the web app's backend and the only confidential client.
pub const API_CLIENT_ID: &str = "olauda-api";
/// The iOS and Android apps, which sign in with PKCE and hold no secret.
pub const NATIVE_CLIENT_ID: &str = "olauda-native";
/// Lets the API manage accounts through the authorization server's service
/// API.
pub const ACCOUNTS_SCOPE: &str = "accounts";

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

impl AccessClaims {
    pub fn authenticated_at(&self) -> DateTime<Utc> {
        DateTime::from_timestamp(self.auth_time, 0).unwrap_or(DateTime::UNIX_EPOCH)
    }

    pub fn expires_at(&self) -> DateTime<Utc> {
        i64::try_from(self.exp)
            .ok()
            .and_then(|exp| DateTime::from_timestamp(exp, 0))
            .unwrap_or(DateTime::UNIX_EPOCH)
    }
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

/// Sessions of one account that started or ended at the authorization
/// server, whichever way: a sign-in, a sign-out, a revocation, a password
/// reset.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionChange {
    pub user_id: Uuid,
    pub ended_sessions: Vec<Uuid>,
}

/// The authorization server's notice to the API about changed sessions,
/// signed with its token key so the API can trust it without a secret of its
/// own.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionNoticeClaims {
    pub iss: String,
    /// The authorization server itself, which is what the notice is from.
    pub sub: String,
    pub aud: String,
    pub exp: u64,
    pub iat: u64,
    pub jti: Uuid,
    pub changes: Vec<SessionChange>,
}

impl SessionNoticeClaims {
    pub fn new(issuer: &str, audience: &str, changes: Vec<SessionChange>) -> Self {
        let now = now_secs();
        Self {
            iss: issuer.to_owned(),
            sub: issuer.to_owned(),
            aud: audience.to_owned(),
            exp: now + SESSION_NOTICE_TTL.as_secs(),
            iat: now,
            jti: Uuid::new_v4(),
            changes,
        }
    }

    pub fn sign(&self, key: &SigningKey) -> Result<String, KeyError> {
        key.sign(SESSION_NOTICE_TYPE, self)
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

impl ClientAssertionClaims {
    pub fn new(client_id: &str, token_endpoint: &str) -> Self {
        let now = now_secs();
        Self {
            iss: client_id.to_owned(),
            sub: client_id.to_owned(),
            aud: token_endpoint.to_owned(),
            exp: now + CLIENT_ASSERTION_TTL.as_secs(),
            iat: now,
            jti: Uuid::new_v4(),
        }
    }

    pub fn sign(&self, key: &SigningKey) -> Result<String, KeyError> {
        key.sign(JWT_TYPE, self)
    }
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

/// The key a token claims to be signed with, to look it up before verifying.
pub fn key_id(token: &str) -> Result<String, TokenError> {
    decode_header(token)
        .ok()
        .and_then(|header| header.kid)
        .ok_or(TokenError::Malformed)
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
    use crate::keys::SigningKeys;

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
        assert_eq!(verified.authenticated_at().timestamp(), issued.auth_time);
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
    fn a_session_notice_never_passes_for_an_access_token() {
        let keys = keys(KEY);
        let notice = SessionNoticeClaims::new(ISSUER, AUDIENCE, Vec::new())
            .sign(keys.active())
            .unwrap();
        assert_eq!(
            verify::<AccessClaims>(&notice, &keys.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );

        let access = keys
            .active()
            .sign(ACCESS_TOKEN_TYPE, &claims(now_secs() + 60))
            .unwrap();
        let as_notice = Expected {
            typ: SESSION_NOTICE_TYPE,
            ..EXPECTED
        };
        assert!(
            verify::<SessionNoticeClaims>(&access, &keys.verification_keys(), as_notice).is_err()
        );
        assert!(
            verify::<SessionNoticeClaims>(&notice, &keys.verification_keys(), as_notice).is_ok()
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
