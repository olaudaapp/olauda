use crate::{
    common::{
        email::EmailService, encryption::EncryptionService, jwt::JwtService, keys::VerificationKeys,
    },
    config::Config,
    mfa::{recovery_codes::RecoveryCodeHasher, second_factor::SecondFactorKeys},
    network_blocks::blocklist::NetworkBlocklist,
    passkeys::relying_party,
};
use anyhow::Context;
use reqwest::Client;
use sqlx::PgPool;
use std::sync::Arc;
use webauthn_rs::Webauthn;

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: Arc<Config>,
    pub http: Client,
    pub jwt: JwtService,
    /// The public half of this server's own signing keys, for the tokens it
    /// gets back (service tokens, ID token hints).
    pub own_keys: VerificationKeys,
    pub email: EmailService,
    pub encryption: EncryptionService,
    pub recovery_codes: RecoveryCodeHasher,
    pub webauthn: Arc<Webauthn>,
    /// Networks nobody signs in or up from; loaded at start.
    pub network_blocks: NetworkBlocklist,
}

impl AppState {
    pub fn new(db: PgPool, config: Config) -> anyhow::Result<Self> {
        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .user_agent("olauda-auth")
            .build()
            .context("Failed to build HTTP client")?;

        let jwt = JwtService::new(&config);
        let own_keys = config.signing_keys.verification_keys();

        let email = EmailService::new(
            Some(config.resend_api_key.clone()),
            config.email_from.clone(),
            config.log_unsent_emails,
        );

        let encryption =
            EncryptionService::new(config.encryption_key.clone(), config.key_pepper.clone());
        let recovery_codes = RecoveryCodeHasher::new(&config.key_pepper);

        let webauthn = relying_party(&config.webauthn).context("Invalid WebAuthn configuration")?;

        Ok(Self {
            db,
            config: Arc::new(config),
            http,
            jwt,
            own_keys,
            email,
            encryption,
            recovery_codes,
            webauthn: Arc::new(webauthn),
            network_blocks: NetworkBlocklist::default(),
        })
    }

    pub fn second_factor_keys(&self) -> SecondFactorKeys<'_> {
        SecondFactorKeys {
            encryption: &self.encryption,
            recovery_codes: &self.recovery_codes,
        }
    }
}

#[cfg(test)]
impl AppState {
    /// A state whose database pool connects only when first used.
    pub fn for_tests() -> Self {
        let config = Config::for_tests();
        let db = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy(&config.database_url)
            .expect("valid database URL");

        Self::new(db, config).expect("valid test configuration")
    }
}
