//! The checks an ID token from a provider passes before its identity counts
//! (OpenID Connect Core 3.1.3.7).
//!
//! The token comes straight from the provider's token endpoint over TLS,
//! which already vouches for who issued it, so its signature is not checked
//! again (step 6 there). Every claim that binds it to this server and to this
//! sign-in is.

use super::provider::IdentityProvider;
use crate::error::{AppError, AppResult};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use serde::{Deserialize, Deserializer};

/// The identity a provider vouched for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProviderProfile {
    pub subject: String,
    pub email: String,
}

#[derive(Debug, Deserialize)]
struct IdTokenClaims {
    iss: String,
    aud: String,
    sub: String,
    #[serde(default)]
    email: String,
    #[serde(default, deserialize_with = "flag")]
    email_verified: bool,
    #[serde(default)]
    nonce: String,
    exp: i64,
}

/// What the ID token has to have been issued for.
pub struct Expected<'a> {
    pub provider: IdentityProvider,
    /// This server's client ID at the provider.
    pub audience: &'a str,
    /// The nonce the authorization request carried.
    pub nonce: &'a str,
    /// Seconds since the Unix epoch.
    pub now: i64,
}

pub fn verify(id_token: &str, expected: &Expected<'_>) -> AppResult<ProviderProfile> {
    let claims = decode(id_token)?;
    let rejected = |reason: &str| Err(AppError::Unauthorized(format!("ID token {reason}.")));

    if !expected.provider.issuers().contains(&claims.iss.as_str()) {
        return rejected("issuer mismatch");
    }
    if expected.audience.is_empty() || claims.aud != expected.audience {
        return rejected("audience mismatch");
    }
    if claims.nonce != expected.nonce {
        return rejected("nonce mismatch");
    }
    if claims.exp < expected.now {
        return rejected("expired");
    }
    if claims.sub.is_empty() || claims.email.is_empty() {
        return rejected("missing subject or email");
    }
    if !claims.email_verified {
        return rejected("email not verified");
    }

    Ok(ProviderProfile {
        subject: claims.sub,
        email: claims.email,
    })
}

fn decode(id_token: &str) -> AppResult<IdTokenClaims> {
    let malformed = || AppError::Unauthorized("Malformed ID token.".into());

    let [_, payload, _] = id_token.split('.').collect::<Vec<_>>()[..] else {
        return Err(malformed());
    };
    let payload = BASE64_URL_SAFE_NO_PAD
        .decode(payload)
        .map_err(|_| malformed())?;
    serde_json::from_slice(&payload).map_err(|_| malformed())
}

/// Apple sends `email_verified` as a boolean or as the string `"true"`.
fn flag<'de, D: Deserializer<'de>>(deserializer: D) -> Result<bool, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Flag {
        Boolean(bool),
        Text(String),
    }

    Ok(match Flag::deserialize(deserializer)? {
        Flag::Boolean(value) => value,
        Flag::Text(value) => value == "true",
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    const NOW: i64 = 1_800_000_000;

    fn token(claims: &Value) -> String {
        let part = |value: &Value| BASE64_URL_SAFE_NO_PAD.encode(value.to_string());
        format!(
            "{}.{}.signature",
            part(&json!({ "alg": "ES256" })),
            part(claims)
        )
    }

    fn apple_claims() -> Value {
        json!({
            "iss": "https://appleid.apple.com",
            "aud": "com.olauda.auth",
            "sub": "001234.abcdef",
            "email": "x7k2@privaterelay.appleid.com",
            "email_verified": "true",
            "is_private_email": "true",
            "nonce": "nonce",
            "exp": NOW + 600,
        })
    }

    fn expected(provider: IdentityProvider) -> Expected<'static> {
        Expected {
            provider,
            audience: "com.olauda.auth",
            nonce: "nonce",
            now: NOW,
        }
    }

    fn with(claim: &str, value: Value) -> String {
        let mut claims = apple_claims();
        claims[claim] = value;
        token(&claims)
    }

    #[test]
    fn an_apple_token_names_the_identity() {
        assert_eq!(
            verify(&token(&apple_claims()), &expected(IdentityProvider::Apple)).unwrap(),
            ProviderProfile {
                subject: "001234.abcdef".into(),
                email: "x7k2@privaterelay.appleid.com".into(),
            }
        );
        assert!(
            verify(
                &with("email_verified", json!(true)),
                &expected(IdentityProvider::Apple)
            )
            .is_ok()
        );
    }

    #[test]
    fn a_token_counts_only_from_its_own_provider() {
        let apple = token(&apple_claims());
        assert!(verify(&apple, &expected(IdentityProvider::Google)).is_err());

        let google = with("iss", json!("https://accounts.google.com"));
        assert!(verify(&google, &expected(IdentityProvider::Google)).is_ok());
        assert!(verify(&google, &expected(IdentityProvider::Apple)).is_err());
    }

    #[test]
    fn a_token_for_another_sign_in_is_refused() {
        let apple = expected(IdentityProvider::Apple);
        for token in [
            with("aud", json!("com.example.other")),
            with("nonce", json!("another nonce")),
            with("exp", json!(NOW - 1)),
            with("email_verified", json!("false")),
            with("email_verified", Value::Null),
            with("email", json!("")),
            with("sub", json!("")),
        ] {
            assert!(verify(&token, &apple).is_err(), "{token} was accepted");
        }

        let without_audience = Expected {
            audience: "",
            ..expected(IdentityProvider::Apple)
        };
        assert!(verify(&with("aud", json!("")), &without_audience).is_err());
    }

    #[test]
    fn a_malformed_token_is_refused() {
        let apple = expected(IdentityProvider::Apple);
        for token in ["", "a.b", "a.%%%.c", "a.e30.c.d"] {
            assert!(verify(token, &apple).is_err(), "{token} was accepted");
        }
    }
}
