//! What only Apple asks for. Instead of a fixed client secret, this server
//! signs a short-lived one with the team's key. And the refresh token Apple
//! hands out with a link is kept, sealed, so it can be revoked when the link
//! or the account ends, as Apple requires of apps that offer signing in with
//! it (App Store Review Guideline 5.1.1(v)).

use crate::{
    common::{
        encryption::{EncryptedPayload, EncryptionService},
        jwt::now_secs,
    },
    config::{AppleConfig, Config},
    error::{AppError, AppResult},
    state::AppState,
};
use jsonwebtoken::{Algorithm, Header};
use serde::Serialize;
use sqlx::PgConnection;
use std::sync::Arc;
use uuid::Uuid;

/// The audience of the client secret, Apple's own issuer.
const AUDIENCE: &str = "https://appleid.apple.com";
const REVOCATION_ENDPOINT: &str = "https://appleid.apple.com/auth/revoke";
/// A secret is signed for each call, so it only has to outlive that call.
const CLIENT_SECRET_TTL_SECS: u64 = 5 * 60;

#[derive(Serialize)]
struct ClientSecretClaims<'a> {
    iss: &'a str,
    sub: &'a str,
    aud: &'a str,
    iat: u64,
    exp: u64,
}

/// The client secret of a call to Apple: a JWT the team's key signs.
pub fn client_secret(config: &AppleConfig) -> AppResult<String> {
    let mut header = Header::new(Algorithm::ES256);
    header.kid = Some(config.key_id.clone());
    let now = now_secs();

    jsonwebtoken::encode(
        &header,
        &ClientSecretClaims {
            iss: &config.team_id,
            sub: &config.client_id,
            aud: AUDIENCE,
            iat: now,
            exp: now + CLIENT_SECRET_TTL_SECS,
        },
        &config.private_key,
    )
    .map_err(|e| AppError::internal(format!("Apple client secret not signed: {e}")))
}

/// Seals Apple's refresh token under the Apple identity it belongs to, so it
/// can be sealed before the Olauda account of a sign-up exists.
pub async fn seal_refresh_token(
    encryption: &EncryptionService,
    subject: &str,
    refresh_token: &str,
) -> AppResult<EncryptedPayload> {
    encryption
        .encrypt(refresh_token, &sealing_context(subject))
        .await
}

fn sealing_context(subject: &str) -> String {
    format!("apple:{subject}")
}

/// An Apple link that just ended, with what revokes it at Apple.
pub struct EndedLink {
    subject: String,
    sealed_refresh_token: Option<serde_json::Value>,
}

impl EndedLink {
    pub fn new(subject: String, sealed_refresh_token: Option<serde_json::Value>) -> Self {
        Self {
            subject,
            sealed_refresh_token,
        }
    }
}

/// The account's Apple link, read before the account is deleted along with
/// it.
pub async fn link_of(conn: &mut PgConnection, user_id: Uuid) -> AppResult<Option<EndedLink>> {
    let link = sqlx::query!(
        r#"SELECT provider_user_id, encrypted_refresh_token
           FROM oauth_accounts WHERE user_id = $1 AND provider = 'apple'"#,
        user_id
    )
    .fetch_optional(conn)
    .await?;

    Ok(link.map(|link| EndedLink::new(link.provider_user_id, link.encrypted_refresh_token)))
}

/// Revokes ended links at Apple.
#[derive(Clone)]
pub struct Revoker {
    http: reqwest::Client,
    config: Arc<Config>,
    encryption: EncryptionService,
}

impl Revoker {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            http: state.http.clone(),
            config: state.config.clone(),
            encryption: state.encryption.clone(),
        }
    }

    /// Revokes the link once its end is committed. Apple then removes Olauda
    /// from the apps that use the Apple Account; a failure leaves only that
    /// entry behind, so it is logged rather than undoing the change.
    pub fn revoke_in_background(&self, link: EndedLink) {
        let revoker = self.clone();

        tokio::spawn(async move {
            if let Err(e) = revoker.revoke(&link).await {
                tracing::warn!("Apple link not revoked: {e}");
            }
        });
    }

    async fn revoke(&self, link: &EndedLink) -> AppResult<()> {
        let Some(sealed) = &link.sealed_refresh_token else {
            return Ok(());
        };
        let config = self
            .config
            .apple
            .as_ref()
            .ok_or_else(|| AppError::internal("Signing in with Apple is not set up"))?;

        let payload: EncryptedPayload = serde_json::from_value(sealed.clone())
            .map_err(|e| AppError::internal(format!("Unreadable Apple refresh token: {e}")))?;
        let refresh_token = self
            .encryption
            .decrypt(&payload, &sealing_context(&link.subject))
            .await?;

        let response = self
            .http
            .post(REVOCATION_ENDPOINT)
            .form(&[
                ("client_id", config.client_id.as_str()),
                ("client_secret", client_secret(config)?.as_str()),
                ("token", refresh_token.as_str()),
                ("token_type_hint", "refresh_token"),
            ])
            .send()
            .await
            .map_err(|e| AppError::internal(format!("Apple unreachable: {e}")))?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(AppError::internal(format!(
                "Apple refused the revocation with {}",
                response.status()
            )))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{DecodingKey, EncodingKey, Validation};
    use p256::pkcs8::{DecodePrivateKey, EncodePrivateKey};

    // A throwaway P-256 key in the form of Apple's .p8 files.
    const PRIVATE_KEY: &str = "-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg6jPFZ0kmAb3BeKZu
mSfO+t7HVVaSp8hLluGXrNneLT2hRANCAATHuGFXw5bkSO//VCIHsk8YwMUFQmGs
IW2sfe56G6clAVOkANlObGREbtjwNqsUhjwfrZaDNbnUDlQRs6ghYOWc
-----END PRIVATE KEY-----";

    #[derive(serde::Deserialize)]
    struct Claims {
        iss: String,
        sub: String,
        exp: u64,
        iat: u64,
    }

    #[test]
    fn the_client_secret_is_what_apple_verifies() {
        let key = p256::SecretKey::from_pkcs8_pem(PRIVATE_KEY).unwrap();
        let config = AppleConfig {
            client_id: "com.olauda.auth".into(),
            team_id: "TEAM123456".into(),
            key_id: "KEY1234567".into(),
            private_key: EncodingKey::from_ec_der(key.to_pkcs8_der().unwrap().as_bytes()),
        };

        let secret = client_secret(&config).unwrap();

        let header = jsonwebtoken::decode_header(&secret).unwrap();
        assert_eq!(header.alg, Algorithm::ES256);
        assert_eq!(header.kid.as_deref(), Some("KEY1234567"));

        let mut validation = Validation::new(Algorithm::ES256);
        validation.set_audience(&[AUDIENCE]);
        let claims = jsonwebtoken::decode::<Claims>(
            &secret,
            &DecodingKey::from_ec_der(&key.public_key().to_sec1_bytes()),
            &validation,
        )
        .unwrap()
        .claims;
        assert_eq!(claims.iss, "TEAM123456");
        assert_eq!(claims.sub, "com.olauda.auth");
        assert_eq!(claims.exp - claims.iat, CLIENT_SECRET_TTL_SECS);
    }

    #[tokio::test]
    async fn a_sealed_token_opens_only_for_its_apple_identity() {
        let encryption = EncryptionService::new("0".repeat(64), "pepper".to_owned());
        let sealed = seal_refresh_token(&encryption, "001234.abcdef", "refresh")
            .await
            .unwrap();

        assert_eq!(
            encryption
                .decrypt(&sealed, &sealing_context("001234.abcdef"))
                .await
                .unwrap(),
            "refresh"
        );
        assert!(
            encryption
                .decrypt(&sealed, &sealing_context("009999.other"))
                .await
                .is_err()
        );
    }
}
