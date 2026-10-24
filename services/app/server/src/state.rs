use crate::{
    common::{
        cloudinary::Cloudinary, email::EmailService, encryption::EncryptionService,
        gotenberg::Gotenberg, hetzner::HetznerCloud, open_holidays::OpenHolidays,
        sealed::SealingKey, wakeup::Wakeup,
    },
    config::Config,
    identity::{client::AuthServerClient, keys::AuthServerKeys},
    realtime::hub::Hub,
};
use reqwest::Client;
use sqlx::PgPool;
use std::sync::Arc;

/// Separates the key the web sessions are sealed with from every other use of
/// the server's encryption key.
const SESSION_SEALING_CONTEXT: &str = "olauda/web-session/v1";
/// Separates the key the push devices' secrets are sealed with.
const PUSH_SEALING_CONTEXT: &str = "olauda/push-device/v1";

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: Arc<Config>,
    pub cloudinary: Cloudinary,
    pub gotenberg: Gotenberg,
    /// Wakes the worker that converts attached office documents.
    pub conversions: Wakeup,
    /// Wakes the sweep that deletes files nothing uses anymore.
    pub asset_sweep: Wakeup,
    /// Wakes the sender of push notifications.
    pub push_deliveries: Wakeup,
    /// Seals the secrets the push devices share with the API.
    pub push_secrets: SealingKey,
    pub hetzner: HetznerCloud,
    pub holidays: OpenHolidays,
    pub email: EmailService,
    pub encryption: EncryptionService,
    /// Verifies access tokens against the authorization server's keys.
    pub auth_keys: AuthServerKeys,
    /// Signs the web app in and manages accounts on the users' behalf.
    pub auth_server: AuthServerClient,
    /// Seals the web sessions' refresh tokens and sign-ins in progress.
    pub sessions: SealingKey,
    pub realtime: Hub,
}

impl AppState {
    pub fn new(db: PgPool, config: Config) -> anyhow::Result<Self> {
        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .user_agent("olauda-api/v2")
            .build()?;

        let cloudinary = Cloudinary::new(http.clone(), &config);
        let gotenberg = Gotenberg::new(http.clone(), &config.gotenberg_url);
        let hetzner = HetznerCloud::new(http.clone(), &config.hetzner);
        let holidays = OpenHolidays::new(http.clone(), db.clone());
        let email = EmailService::new(&config.resend_api_key);

        let encryption = EncryptionService::new(
            config.encryption_key.clone(),
            config.user_key_pepper.clone(),
        );

        let auth_keys = AuthServerKeys::new(
            http.clone(),
            &config.auth.internal_url,
            &config.auth.issuer,
            &config.api_origin,
        );
        let auth_server = AuthServerClient::new(http.clone(), &config.auth);
        let sessions = SealingKey::derive(&config.encryption_key, SESSION_SEALING_CONTEXT);
        let push_secrets = SealingKey::derive(&config.encryption_key, PUSH_SEALING_CONTEXT);

        Ok(Self {
            db,
            config: Arc::new(config),
            cloudinary,
            gotenberg,
            conversions: Wakeup::default(),
            asset_sweep: Wakeup::default(),
            push_deliveries: Wakeup::default(),
            push_secrets,
            hetzner,
            holidays,
            email,
            encryption,
            auth_keys,
            auth_server,
            sessions,
            realtime: Hub::default(),
        })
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
