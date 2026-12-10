//! What Sign in with Apple needs beyond OpenID Connect: its client secret is
//! not a stored string but a JWT this server signs with the key from the
//! Apple Developer account.

use super::provider::APPLE_ISSUER;
use crate::{
    common::jwt::now_secs,
    config::AppleSignInConfig,
    error::{AppError, AppResult},
};
use jsonwebtoken::{Algorithm, Header};
use serde::Serialize;

/// Minted for each code exchange, so it only has to outlive that request.
/// Apple accepts up to six months.
const CLIENT_SECRET_TTL_SECS: u64 = 5 * 60;

#[derive(Serialize)]
struct ClientSecretClaims<'a> {
    iss: &'a str,
    sub: &'a str,
    aud: &'static str,
    iat: u64,
    exp: u64,
}

/// The `client_secret` of a request to Apple's token endpoint (ES256,
/// issued by the team, about the Services ID).
pub fn client_secret(apple: &AppleSignInConfig) -> AppResult<String> {
    let now = now_secs();
    let mut header = Header::new(Algorithm::ES256);
    header.kid = Some(apple.key_id.clone());

    jsonwebtoken::encode(
        &header,
        &ClientSecretClaims {
            iss: &apple.team_id,
            sub: &apple.client_id,
            aud: APPLE_ISSUER,
            iat: now,
            exp: now + CLIENT_SECRET_TTL_SECS,
        },
        &apple.private_key,
    )
    .map_err(|e| AppError::internal(format!("Apple client secret: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::apple_private_key;
    use jsonwebtoken::{DecodingKey, Validation};
    use p256::pkcs8::DecodePublicKey;

    // A throwaway P-256 key pair in the form Apple hands out (PKCS #8).
    const PRIVATE_KEY: &str = "-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgj6va/4+NJfp3AuVZ
VgtHGaJfi1djKsWWlcridI95SoqhRANCAASdbCNbL8tA4ZokxfJ6QyAkdZIVC4Gm
7ZJGsxW8nH0z/UB2QhKKRodLSVp8N9pADkj1CbR5Eq8gqVZE/2VNk10c
-----END PRIVATE KEY-----";
    const PUBLIC_KEY: &str = "-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEnWwjWy/LQOGaJMXyekMgJHWSFQuB
pu2SRrMVvJx9M/1AdkISikaHS0lafDfaQA5I9Qm0eRKvIKlWRP9lTZNdHA==
-----END PUBLIC KEY-----";

    /// `DecodingKey::from_ec_der` takes the bare point, not the SPKI document.
    fn public_key_point() -> Vec<u8> {
        p256::ecdsa::VerifyingKey::from_public_key_pem(PUBLIC_KEY)
            .unwrap()
            .to_encoded_point(false)
            .as_bytes()
            .to_vec()
    }

    #[derive(serde::Deserialize)]
    struct Claims {
        iss: String,
        sub: String,
    }

    #[test]
    fn the_client_secret_is_signed_by_the_team_for_the_services_id() {
        let apple = AppleSignInConfig {
            client_id: "com.olauda.signin".into(),
            team_id: "TEAM123456".into(),
            key_id: "KEY1234567".into(),
            private_key: apple_private_key(PRIVATE_KEY).unwrap(),
        };

        let secret = client_secret(&apple).unwrap();

        let header = jsonwebtoken::decode_header(&secret).unwrap();
        assert_eq!(header.alg, Algorithm::ES256);
        assert_eq!(header.kid.as_deref(), Some("KEY1234567"));

        let mut validation = Validation::new(Algorithm::ES256);
        validation.set_audience(&[APPLE_ISSUER]);
        let claims = jsonwebtoken::decode::<Claims>(
            &secret,
            &DecodingKey::from_ec_der(&public_key_point()),
            &validation,
        )
        .unwrap()
        .claims;
        assert_eq!(claims.iss, "TEAM123456");
        assert_eq!(claims.sub, "com.olauda.signin");
    }
}
