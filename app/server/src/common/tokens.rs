//! The tokens the API exchanges with the authorization server, and the checks
//! it verifies them with.
//!
//! A verifier pins the algorithm, the issuer, the audience and the token type,
//! so neither a token meant for another audience nor an ID token can stand in
//! for an access token (RFC 9068, RFC 8725).

use crate::common::keys::{KeyError, SigningKey, VerificationKeys};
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

/// Issuer and verifier run on clocks that are synchronized, but not on one.
const CLOCK_LEEWAY_SECS: u64 = 30;

/// The API: the web app's backend and the only confidential client.
pub const API_CLIENT_ID: &str = "olauda-api";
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

pub fn verify<C: DeserializeOwned>(
    token: &str,
    keys: &VerificationKeys,
    expected: Expected<'_>,
) -> Result<C, TokenError> {
    verify_with(token, keys, expected)
}

fn verify_with<C: DeserializeOwned>(
    token: &str,
    keys: &VerificationKeys,
    expected: Expected<'_>,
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

    decode::<C>(token, key, &validation)
        .map(|data| data.claims)
        .map_err(|_| TokenError::Rejected)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::keys::SigningKey;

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
            client_id: API_CLIENT_ID.to_owned(),
            sid: Uuid::new_v4(),
            email: "user@example.com".to_owned(),
            auth_time: 1_800_000_000,
        }
    }

    fn key(pem: &str) -> SigningKey {
        SigningKey::from_pem(pem).unwrap()
    }

    #[test]
    fn an_access_token_verifies_with_the_published_keys() {
        let key = key(KEY);
        let issued = claims(now_secs() + 60);
        let token = key.sign(ACCESS_TOKEN_TYPE, &issued).unwrap();

        let verified: AccessClaims = verify(&token, &key.verification_keys(), EXPECTED).unwrap();
        assert_eq!(verified.sub, issued.sub);
        assert_eq!(verified.authenticated_at().timestamp(), issued.auth_time);
    }

    #[test]
    fn a_token_of_another_type_is_rejected() {
        let key = key(KEY);
        let token = key.sign(JWT_TYPE, &claims(now_secs() + 60)).unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &key.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn a_session_notice_never_passes_for_an_access_token() {
        let key = key(KEY);
        let notice_claims = SessionNoticeClaims {
            iss: ISSUER.to_owned(),
            sub: ISSUER.to_owned(),
            aud: AUDIENCE.to_owned(),
            exp: now_secs() + 60,
            iat: now_secs(),
            jti: Uuid::new_v4(),
            changes: Vec::new(),
        };
        let notice = key.sign(SESSION_NOTICE_TYPE, &notice_claims).unwrap();
        assert_eq!(
            verify::<AccessClaims>(&notice, &key.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );

        let access = key
            .sign(ACCESS_TOKEN_TYPE, &claims(now_secs() + 60))
            .unwrap();
        let as_notice = Expected {
            typ: SESSION_NOTICE_TYPE,
            ..EXPECTED
        };
        assert!(
            verify::<SessionNoticeClaims>(&access, &key.verification_keys(), as_notice).is_err()
        );
        assert!(
            verify::<SessionNoticeClaims>(&notice, &key.verification_keys(), as_notice).is_ok()
        );
    }

    #[test]
    fn a_token_for_another_audience_is_rejected() {
        let key = key(KEY);
        let mut issued = claims(now_secs() + 60);
        issued.aud = "https://elsewhere.example.com".to_owned();
        let token = key.sign(ACCESS_TOKEN_TYPE, &issued).unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &key.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn an_expired_token_is_rejected() {
        let key = key(KEY);
        let token = key
            .sign(
                ACCESS_TOKEN_TYPE,
                &claims(now_secs() - CLOCK_LEEWAY_SECS - 1),
            )
            .unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &key.verification_keys(), EXPECTED).unwrap_err(),
            TokenError::Rejected
        );
    }

    #[test]
    fn a_token_signed_by_an_unknown_key_names_it() {
        let signer = key(OTHER_KEY);
        let token = signer
            .sign(ACCESS_TOKEN_TYPE, &claims(now_secs() + 60))
            .unwrap();

        assert_eq!(
            verify::<AccessClaims>(&token, &key(KEY).verification_keys(), EXPECTED).unwrap_err(),
            TokenError::UnknownKey(signer.kid().to_owned())
        );
    }
}
