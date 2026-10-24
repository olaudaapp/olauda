use crate::common::keys::{SigningKeys, VerificationKeys};
use anyhow::{Context, Result};
use jsonwebtoken::EncodingKey;
use p256::pkcs8::{DecodePrivateKey, EncodePrivateKey};
use std::time::Duration;
use url::Url;

#[derive(Debug, Clone)]
pub struct Config {
    pub port: u16,
    /// This server's own origin and the `iss` of every token it signs.
    pub issuer: String,
    /// The web app, where sign-in flows return and links in emails point.
    pub app_origin: String,
    /// The API, the audience of access tokens and the web app's backend.
    pub api_origin: String,
    /// Where this server reaches the API to tell it about sessions that
    /// started or ended; without it, the API learns of ended sessions only
    /// when their refresh is refused.
    pub api_internal_url: Option<String>,
    /// Without an email provider, development logs emails instead of failing.
    pub log_unsent_emails: bool,
    pub database_url: String,
    /// Signs tokens; the first key signs, all of them are published.
    pub signing_keys: SigningKeys,
    /// Verifies the API's client assertions (`private_key_jwt`).
    pub api_client_keys: VerificationKeys,
    pub password_reset_jwt_secret: String,
    pub mfa_pending_jwt_secret: String,
    pub oauth_pending_jwt_secret: String,
    pub google_client_id: Option<String>,
    pub google_client_secret: Option<String>,
    /// Signing in with Apple, once it is set up.
    pub apple: Option<AppleConfig>,
    pub encryption_key: String,
    pub key_pepper: String,
    pub resend_api_key: String,
    pub email_from: String,
    pub geoip_service_url: String,
    pub webauthn: WebauthnConfig,
}

/// Signing in with Apple, as set up in Apple's developer account: a Services
/// ID for the web, and a key of the team that signs the client secret Apple
/// asks for instead of a fixed one.
#[derive(Clone)]
pub struct AppleConfig {
    /// The Services ID, the `aud` of Apple's ID tokens.
    pub client_id: String,
    pub team_id: String,
    pub key_id: String,
    /// The key's `.p8` file: an ES256 private key.
    pub private_key: EncodingKey,
}

impl std::fmt::Debug for AppleConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AppleConfig")
            .field("client_id", &self.client_id)
            .field("team_id", &self.team_id)
            .field("key_id", &self.key_id)
            .finish_non_exhaustive()
    }
}

/// Who passkeys are bound to. The browser checks both against the page the
/// ceremony runs on, which is always the auth client here.
#[derive(Debug, Clone)]
pub struct WebauthnConfig {
    /// Every passkey is bound to this domain for good: changing it later
    /// makes all registered passkeys unusable.
    pub rp_id: String,
    pub rp_origin: Url,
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

        let node_env = std::env::var("NODE_ENV").unwrap_or_else(|_| "development".into());
        let is_production = node_env == "production";

        let port = std::env::var("PORT")
            .unwrap_or_else(|_| "3000".into())
            .parse::<u16>()
            .context("PORT must be a valid port number")?;

        let issuer = origin("AUTH_ISSUER")?;
        let app_origin = origin("APP_ORIGIN")?;
        let api_origin = origin("API_ORIGIN")?;
        let webauthn = WebauthnConfig::from_env(&issuer)?;

        let signing_keys = SigningKeys::from_pem_list(&require("AUTH_SIGNING_KEYS")?)
            .context("AUTH_SIGNING_KEYS must hold Ed25519 private keys in PEM form")?;
        let api_client_keys =
            VerificationKeys::from_public_pem_list(&require("API_CLIENT_PUBLIC_KEYS")?)
                .context("API_CLIENT_PUBLIC_KEYS must hold Ed25519 public keys in PEM form")?;

        let key_pepper = require("AUTH_KEY_PEPPER")?;

        Ok(Self {
            port,
            issuer,
            app_origin,
            api_origin,
            api_internal_url: optional("API_INTERNAL_URL")
                .map(|url| url.trim_end_matches('/').to_owned()),
            log_unsent_emails: !is_production,
            database_url: require("DATABASE_URL")?,
            signing_keys,
            api_client_keys,
            password_reset_jwt_secret: require_min("PASSWORD_RESET_JWT_SECRET", 32)?,
            mfa_pending_jwt_secret: require_min("MFA_PENDING_JWT_SECRET", 32)?,
            oauth_pending_jwt_secret: require_min("OAUTH_PENDING_JWT_SECRET", 32)?,
            google_client_id: optional("GOOGLE_OAUTH_CLIENT_ID"),
            google_client_secret: optional("GOOGLE_OAUTH_CLIENT_SECRET"),
            apple: AppleConfig::from_env()?,
            encryption_key: require("AUTH_ENCRYPTION_KEY")?,
            key_pepper,
            // Development logs the emails it cannot send; production must send them.
            resend_api_key: if is_production {
                require("RESEND_API_KEY")?
            } else {
                optional("RESEND_API_KEY").unwrap_or_default()
            },
            email_from: std::env::var("EMAIL_FROM")
                .unwrap_or_else(|_| "Olauda <noreply@olauda.com>".into()),
            geoip_service_url: std::env::var("GEOIP_SERVICE_URL")
                .unwrap_or_else(|_| "http://geoip:8080".into()),
            webauthn,
        })
    }

    /// Where the API receives the codes of the web app's sign-ins.
    pub fn api_redirect_uri(&self) -> String {
        format!("{}/auth/callback", self.api_origin)
    }

    /// Where the native apps receive their codes: a universal link (iOS) and
    /// app link (Android) on the app's domain. The debug build
    /// (`com.olauda.app.debug`) has a link of its own, so it can be installed
    /// beside the store app without either catching the other's sign-ins.
    pub fn native_redirect_uris(&self) -> Vec<String> {
        ["/app/callback", "/app/debug/callback"]
            .map(|path| format!("{}{path}", self.app_origin))
            .into()
    }
}

impl AppleConfig {
    /// All four or none: a partial setup fails the start rather than every
    /// sign-in with Apple.
    fn from_env() -> Result<Option<Self>> {
        let setup = [
            "APPLE_SIGN_IN_CLIENT_ID",
            "APPLE_SIGN_IN_TEAM_ID",
            "APPLE_SIGN_IN_KEY_ID",
            "APPLE_SIGN_IN_PRIVATE_KEY",
        ]
        .map(optional);

        let [Some(client_id), Some(team_id), Some(key_id), Some(pem)] = setup else {
            if setup.iter().any(Option::is_some) {
                anyhow::bail!("Signing in with Apple needs all four APPLE_SIGN_IN_* variables");
            }
            return Ok(None);
        };

        let private_key = p256::SecretKey::from_pkcs8_pem(pem.trim())
            .ok()
            .and_then(|key| key.to_pkcs8_der().ok())
            .context("APPLE_SIGN_IN_PRIVATE_KEY must hold the key's .p8 file")?;
        let private_key = EncodingKey::from_ec_der(private_key.as_bytes());

        Ok(Some(Self {
            client_id,
            team_id,
            key_id,
            private_key,
        }))
    }
}

impl WebauthnConfig {
    /// Passkeys are only ever entered at the auth client, so only its origin
    /// is allowed. The ID is required: a default taken from the host would
    /// bind every passkey to that host alone, and the app's domain could no
    /// longer tell the passkey manager about them.
    fn from_env(issuer: &str) -> Result<Self> {
        Ok(Self {
            rp_id: require("WEBAUTHN_RP_ID")?,
            rp_origin: Url::parse(issuer).context("invalid origin")?,
        })
    }
}

/// An origin without a trailing slash, as browsers send it in `Origin`.
fn origin(key: &str) -> Result<String> {
    let value = require(key)?;
    let url = Url::parse(&value).with_context(|| format!("{key} is not a valid URL: {value}"))?;
    Ok(url.origin().ascii_serialization())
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

fn require_min(key: &str, min_len: usize) -> Result<String> {
    let val = require(key)?;

    if val.len() < min_len {
        anyhow::bail!("{key} must be at least {min_len} characters long");
    }

    Ok(val)
}

#[cfg(test)]
impl Config {
    /// A complete configuration that reaches nothing, for tests that build
    /// the application without serving it.
    pub fn for_tests() -> Self {
        let secret = "test-secret-that-is-long-enough-for-hs256".to_owned();
        let key = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIH7WPnZaHtVI9T9NzJ4n7FZ4JaIJd0hsuZkZfc5hafM/
-----END PRIVATE KEY-----";
        let signing_keys = SigningKeys::from_pem_list(key).expect("valid test key");
        let api_client_keys = signing_keys.verification_keys();
        let issuer = "http://localhost:5174";
        let app_origin = "http://localhost:5173";

        Self {
            port: 0,
            issuer: issuer.to_owned(),
            app_origin: app_origin.to_owned(),
            api_origin: "http://localhost:3000".to_owned(),
            api_internal_url: None,
            log_unsent_emails: true,
            database_url: "postgres://localhost/unused".to_owned(),
            signing_keys,
            api_client_keys,
            password_reset_jwt_secret: secret.clone(),
            mfa_pending_jwt_secret: secret.clone(),
            oauth_pending_jwt_secret: secret,
            google_client_id: None,
            google_client_secret: None,
            apple: None,
            encryption_key: "0".repeat(64),
            key_pepper: "pepper".to_owned(),
            resend_api_key: String::new(),
            email_from: "Olauda <test@example.com>".to_owned(),
            geoip_service_url: "http://localhost:0".to_owned(),
            webauthn: WebauthnConfig {
                rp_id: "localhost".to_owned(),
                rp_origin: Url::parse(issuer).expect("valid origin"),
            },
        }
    }
}

pub const REFRESH_TOKEN_TTL: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// How long a rotated refresh token may still be exchanged. Parallel refreshes
/// (several tabs, a reload racing an in-flight refresh) legitimately present
/// the same token; only a replay after this window counts as theft.
pub const REFRESH_REUSE_GRACE: Duration = Duration::from_secs(30);
/// How long a browser's sign-in here lets new authorizations skip the login
/// UI. A school day; the clients' sessions run on their refresh tokens.
pub const BROWSER_SESSION_TTL: Duration = Duration::from_secs(12 * 60 * 60);
/// How long the user may take at the auth client for one authorization request.
pub const AUTHORIZATION_REQUEST_TTL: Duration = Duration::from_secs(30 * 60);
/// Authorization codes are redeemed by the client right away (RFC 6749
/// recommends at most ten minutes).
pub const AUTHORIZATION_CODE_TTL: Duration = Duration::from_secs(60);
pub const ID_TOKEN_TTL: Duration = Duration::from_secs(5 * 60);
pub const MFA_PENDING_TTL: Duration = Duration::from_secs(5 * 60);
pub const PASSWORD_RESET_TTL: Duration = Duration::from_secs(15 * 60);
pub const PASSWORD_RESET_CODE_TTL: Duration = Duration::from_secs(30 * 60);
pub const EMAIL_VERIFY_TTL: Duration = Duration::from_secs(2 * 24 * 60 * 60);
/// How long a passkey registration or sign-in may take, and the timeout the
/// browser is given for it.
pub const PASSKEY_CEREMONY_TTL: Duration = Duration::from_secs(5 * 60);
/// How recently the user must have proven who they are to perform a sensitive
/// action, such as adding a passkey or turning off two-factor authentication.
pub const REAUTH_WINDOW: Duration = Duration::from_secs(10 * 60);
/// How long the second factor may take after a confirmation with Google or
/// Apple.
pub const REAUTH_PENDING_TTL: Duration = Duration::from_secs(5 * 60);
/// How long the link to an account action stays valid. The app opens it as
/// soon as it got it.
pub const ACCOUNT_ACTION_TICKET_TTL: Duration = Duration::from_secs(5 * 60);
/// How long the user may take for an account action once its page is open,
/// such as for setting up an authenticator app.
pub const ACCOUNT_ACTION_TTL: Duration = Duration::from_secs(30 * 60);

/// `chrono` arithmetic counterpart of the TTL constants above. The values are
/// small, fixed multiples of a second, so the conversion is always in range.
pub fn chrono_ttl(ttl: Duration) -> chrono::TimeDelta {
    chrono::TimeDelta::try_seconds(ttl.as_secs() as i64).unwrap_or(chrono::TimeDelta::MAX)
}

// The `__Host-` prefix makes the browser refuse the cookie unless it is
// Secure, host-only and on `/`, so no subdomain can set or read it. Browsers
// accept Secure cookies from http://localhost, so development needs no TLS.
pub const BROWSER_SESSION_COOKIE: &str = "__Host-auth_session";
pub const MFA_PENDING_COOKIE: &str = "__Host-mfa_pending";
pub const OAUTH_STATE_COOKIE: &str = "__Host-oauth_state";
pub const OAUTH_PENDING_COOKIE: &str = "__Host-oauth_pending";
pub const ACCOUNT_ACTION_COOKIE: &str = "__Host-account_action";
