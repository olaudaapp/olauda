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
    /// The event broker (Redis) the API reads other services' events from,
    /// with the API's own user: `redis://app:<password>@host:6379`.
    pub event_broker_url: String,
    pub encryption_key: String,
    pub cloudinary_cloud_name: String,
    pub cloudinary_api_key: String,
    pub cloudinary_api_secret: String,
    /// Without it the superadmin's email overview stays empty.
    pub resend_api_key: String,
    /// Optional: the classifier, for media checks, duplicate detection,
    /// announcement suggestions and whether a task can be solved. The paid key
    /// in production; the free tier is for development only.
    pub gemini_api_key: String,
    /// Optional, paid: text generation, for solving tasks and importing
    /// timetables from an image. Falls back to `gemini_api_key` when unset.
    pub gemini_generation_api_key: String,
    /// Optional: internal GeoIP service (`services/geoip`), used to preselect
    /// a new group's holiday region from the creator's location.
    pub geoip_url: Option<String>,
    pub gotenberg_url: String,
    pub hetzner: HetznerConfig,
    pub outside_services: OutsideServices,
}

/// Where the services outside this deployment are. The local stack (`dev/`)
/// answers in their place, as none of them can be had on a laptop.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OutsideServices {
    pub cloudinary_api: String,
    /// Where clients load stored files from.
    pub cloudinary_files: String,
    pub gemini: String,
    pub hetzner: String,
    pub open_holidays: String,
}

impl Default for OutsideServices {
    fn default() -> Self {
        Self {
            cloudinary_api: "https://api.cloudinary.com".to_owned(),
            cloudinary_files: "https://res.cloudinary.com".to_owned(),
            gemini: "https://generativelanguage.googleapis.com".to_owned(),
            hetzner: "https://api.hetzner.cloud".to_owned(),
            open_holidays: "https://openholidaysapi.org".to_owned(),
        }
    }
}

impl OutsideServices {
    fn stand_in(url: &str) -> Self {
        let url = url.trim_end_matches('/');
        Self {
            cloudinary_api: format!("{url}/cloudinary/api"),
            cloudinary_files: format!("{url}/cloudinary/files"),
            gemini: format!("{url}/gemini"),
            hetzner: format!("{url}/hetzner"),
            open_holidays: format!("{url}/holidays"),
        }
    }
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
            event_broker_url: require("EVENT_BROKER_URL")?,
            encryption_key: require("ENCRYPTION_KEY")?,
            cloudinary_cloud_name: require("CLOUDINARY_CLOUD_NAME")?,
            cloudinary_api_key: require("CLOUDINARY_API_KEY")?,
            cloudinary_api_secret: require("CLOUDINARY_API_SECRET")?,
            resend_api_key: optional("RESEND_API_KEY").unwrap_or_default(),
            gemini_api_key: optional("GEMINI_API_KEY").unwrap_or_default(),
            gemini_generation_api_key: optional("GEMINI_GENERATION_API_KEY")
                .or_else(|| optional("GEMINI_API_KEY"))
                .unwrap_or_default(),
            geoip_url: optional("GEOIP_SERVICE_URL"),
            gotenberg_url: std::env::var("GOTENBERG_URL")
                .unwrap_or_else(|_| "http://gotenberg:3000".into()),
            hetzner: hetzner_from_env()?,
            outside_services: optional("OUTSIDE_SERVICES_URL")
                .map_or_else(OutsideServices::default, |url| {
                    OutsideServices::stand_in(&url)
                }),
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
            event_broker_url: "redis://localhost:0".to_owned(),
            encryption_key: "0".repeat(64),
            cloudinary_cloud_name: String::new(),
            cloudinary_api_key: String::new(),
            cloudinary_api_secret: String::new(),
            resend_api_key: String::new(),
            gemini_api_key: String::new(),
            gemini_generation_api_key: String::new(),
            geoip_url: None,
            gotenberg_url: "http://localhost:0".to_owned(),
            hetzner: HetznerConfig {
                api_token: String::new(),
                server_id: 0,
            },
            outside_services: OutsideServices::default(),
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
