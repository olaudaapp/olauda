use crate::common::keys::SigningKey;
use anyhow::{Context, Result};
use std::time::Duration;
use url::Url;

#[derive(Debug, Clone)]
pub struct Config {
    pub port: u16,
    /// The web app, the only site whose requests may carry the session
    /// cookie.
    pub app_origin: String,
    /// This API's own origin: the audience of its access tokens and where the
    /// authorization server returns the web app's sign-ins.
    pub api_origin: String,
    pub auth: AuthServerConfig,
    pub database_url: String,
    pub encryption_key: String,
    pub user_key_pepper: String,
    pub cloudinary_cloud_name: String,
    pub cloudinary_api_key: String,
    pub cloudinary_api_secret: String,
    /// Without it the superadmin's email overview stays empty.
    pub resend_api_key: String,
    pub gotenberg_url: String,
    pub hetzner: HetznerConfig,
    pub push: PushConfig,
}

/// Where the authorization server is and how the API proves who it is.
#[derive(Debug, Clone)]
pub struct AuthServerConfig {
    /// The issuer the tokens name, as browsers reach it.
    pub issuer: String,
    /// Where the API itself reaches it, inside the server's network.
    pub internal_url: String,
    /// Signs the API's client assertions (`private_key_jwt`).
    pub client_key: SigningKey,
}

#[derive(Clone)]
pub struct HetznerConfig {
    pub api_token: String,
    pub server_id: u64,
}

impl std::fmt::Debug for HetznerConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("HetznerConfig")
            .field("api_token", &"[redacted]")
            .field("server_id", &self.server_id)
            .finish()
    }
}

/// The push services that reach the native apps. Either may be left out;
/// devices of its platform then register but receive nothing.
#[derive(Debug, Clone, Default)]
pub struct PushConfig {
    pub apns: Option<ApnsConfig>,
    pub fcm: Option<FcmConfig>,
}

/// Apple's push service, reached with the team's APNs key.
#[derive(Clone)]
pub struct ApnsConfig {
    pub team_id: String,
    pub key_id: String,
    /// The key in PKCS#8 DER, as ES256 signing takes it.
    pub key_der: Vec<u8>,
}

impl std::fmt::Debug for ApnsConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ApnsConfig")
            .field("team_id", &self.team_id)
            .field("key_id", &self.key_id)
            .field("key_der", &"[redacted]")
            .finish()
    }
}

/// Firebase Cloud Messaging, reached as the project's service account.
#[derive(Clone)]
pub struct FcmConfig {
    pub project_id: String,
    pub client_email: String,
    pub private_key_id: String,
    pub token_uri: String,
    /// The account's RSA key in PKCS#1 DER, as RS256 signing takes it.
    pub private_key_der: Vec<u8>,
}

impl std::fmt::Debug for FcmConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("FcmConfig")
            .field("project_id", &self.project_id)
            .field("client_email", &self.client_email)
            .field("private_key_der", &"[redacted]")
            .finish_non_exhaustive()
    }
}

/// The fields of a Google service account's key file the API reads.
#[derive(serde::Deserialize)]
struct ServiceAccountKey {
    project_id: String,
    client_email: String,
    private_key_id: String,
    private_key: String,
    token_uri: String,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        // Production passes real env vars and has no .env file. A malformed one
        // must not be skipped silently, which would drop every variable in it.
        if let Err(err) = dotenvy::dotenv()
            && !err.not_found()
        {
            return Err(err).context("Failed to parse .env");
        }

        let port = std::env::var("PORT")
            .unwrap_or_else(|_| "3000".into())
            .parse::<u16>()
            .context("PORT must be a valid port number")?;

        let issuer = origin("AUTH_ISSUER")?;
        let auth = AuthServerConfig {
            internal_url: optional("AUTH_INTERNAL_URL").map_or_else(
                || issuer.clone(),
                |url| url.trim_end_matches('/').to_owned(),
            ),
            issuer,
            client_key: SigningKey::from_pem(&require("API_CLIENT_SIGNING_KEY")?)
                .context("API_CLIENT_SIGNING_KEY must be an Ed25519 private key in PEM form")?,
        };

        Ok(Self {
            port,
            app_origin: origin("APP_ORIGIN")?,
            api_origin: origin("API_ORIGIN")?,
            auth,
            database_url: require("DATABASE_URL")?,
            encryption_key: require("ENCRYPTION_KEY")?,
            user_key_pepper: require("USER_KEY_PEPPER")?,
            cloudinary_cloud_name: require("CLOUDINARY_CLOUD_NAME")?,
            cloudinary_api_key: require("CLOUDINARY_API_KEY")?,
            cloudinary_api_secret: require("CLOUDINARY_API_SECRET")?,
            resend_api_key: optional("RESEND_API_KEY").unwrap_or_default(),
            gotenberg_url: std::env::var("GOTENBERG_URL")
                .unwrap_or_else(|_| "http://gotenberg:3000".into()),
            hetzner: hetzner_from_env()?,
            push: PushConfig {
                apns: apns_from_env()?,
                fcm: fcm_from_env()?,
            },
        })
    }

    /// Where the authorization server sends the web app's sign-ins back to.
    pub fn redirect_uri(&self) -> String {
        format!("{}/auth/callback", self.api_origin)
    }
}

/// A variable left blank, as in `.env.example`, counts as unset.
fn optional(key: &str) -> Option<String> {
    std::env::var(key)
        .ok()
        .filter(|value| !value.trim().is_empty())
}

fn require(key: &str) -> Result<String> {
    optional(key).with_context(|| format!("Missing required env var: {key}"))
}

/// An origin without a trailing slash, as browsers send it in `Origin`.
fn origin(key: &str) -> Result<String> {
    let value = require(key)?;
    let url = Url::parse(&value).with_context(|| format!("{key} is not a valid URL: {value}"))?;
    Ok(url.origin().ascii_serialization())
}

fn hetzner_from_env() -> Result<HetznerConfig> {
    Ok(HetznerConfig {
        api_token: require("HETZNER_API_TOKEN")?,
        server_id: require("HETZNER_SERVER_ID")?
            .parse()
            .context("HETZNER_SERVER_ID must be the numeric ID of a Hetzner Cloud server")?,
    })
}

fn apns_from_env() -> Result<Option<ApnsConfig>> {
    use p256::pkcs8::{DecodePrivateKey, EncodePrivateKey};

    let Some(key) = optional("APNS_KEY") else {
        return Ok(None);
    };
    let key = p256::SecretKey::from_pkcs8_pem(key.trim())
        .ok()
        .and_then(|key| key.to_pkcs8_der().ok())
        .context("APNS_KEY must be the content of the .p8 file of an APNs key")?;

    Ok(Some(ApnsConfig {
        team_id: require("APNS_TEAM_ID")?,
        key_id: require("APNS_KEY_ID")?,
        key_der: key.as_bytes().to_vec(),
    }))
}

fn fcm_from_env() -> Result<Option<FcmConfig>> {
    use rsa::{pkcs1::EncodeRsaPrivateKey, pkcs8::DecodePrivateKey};

    let Some(account) = optional("FCM_SERVICE_ACCOUNT") else {
        return Ok(None);
    };
    let account: ServiceAccountKey = serde_json::from_str(&account)
        .context("FCM_SERVICE_ACCOUNT must be the key file of a Google service account")?;
    let key = rsa::RsaPrivateKey::from_pkcs8_pem(&account.private_key)
        .ok()
        .and_then(|key| key.to_pkcs1_der().ok())
        .context("The private key of FCM_SERVICE_ACCOUNT is not an RSA key in PEM form")?;

    Ok(Some(FcmConfig {
        project_id: account.project_id,
        client_email: account.client_email,
        private_key_id: account.private_key_id,
        token_uri: account.token_uri,
        private_key_der: key.as_bytes().to_vec(),
    }))
}

#[cfg(test)]
impl Config {
    /// A complete configuration that reaches nothing, for tests that build
    /// the application without serving it.
    pub fn for_tests() -> Self {
        let key = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIH7WPnZaHtVI9T9NzJ4n7FZ4JaIJd0hsuZkZfc5hafM/
-----END PRIVATE KEY-----";

        Self {
            port: 0,
            app_origin: "http://localhost:5173".to_owned(),
            api_origin: "http://localhost:3000".to_owned(),
            auth: AuthServerConfig {
                issuer: "http://localhost:5174".to_owned(),
                internal_url: "http://localhost:0".to_owned(),
                client_key: SigningKey::from_pem(key).expect("valid test key"),
            },
            database_url: "postgres://localhost/unused".to_owned(),
            encryption_key: "0".repeat(64),
            user_key_pepper: "pepper".to_owned(),
            cloudinary_cloud_name: String::new(),
            cloudinary_api_key: String::new(),
            cloudinary_api_secret: String::new(),
            resend_api_key: String::new(),
            gotenberg_url: "http://localhost:0".to_owned(),
            hetzner: HetznerConfig {
                api_token: String::new(),
                server_id: 0,
            },
            push: PushConfig::default(),
        }
    }
}

/// How long the web app's session lasts without being used. Each refresh
/// renews it; the refresh token at the authorization server ends it as well.
pub const WEB_SESSION_TTL: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// How long a sign-in may take between leaving for the authorization server
/// and coming back.
pub const WEB_LOGIN_TTL: Duration = Duration::from_secs(30 * 60);

/// `chrono` arithmetic counterpart of the TTL constants above. The values are
/// small, fixed multiples of a second, so the conversion is always in range.
pub fn chrono_ttl(ttl: Duration) -> chrono::TimeDelta {
    chrono::TimeDelta::try_seconds(ttl.as_secs() as i64).unwrap_or(chrono::TimeDelta::MAX)
}

// The `__Host-` prefix makes the browser refuse the cookie unless it is
// Secure, host-only and on `/`, so no other site under olauda.com can set or
// read it. Browsers accept Secure cookies from http://localhost, so
// development needs no TLS.
pub const SESSION_COOKIE: &str = "__Host-session";
/// Holds a sign-in in progress (state, nonce, PKCE verifier), encrypted.
pub const LOGIN_COOKIE: &str = "__Host-login";
