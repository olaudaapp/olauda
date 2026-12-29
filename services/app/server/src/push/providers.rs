use super::{PushPlatform, PushRegistration};
use anyhow::{Context, Result};
use base64::{Engine, prelude::BASE64_STANDARD};
use chrono::{DateTime, TimeDelta, Utc};
use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
use pkcs8::{PrivateKeyInfo, SecretDocument};
use reqwest::{Client, Response, StatusCode};
use serde::Deserialize;
use serde_json::{Value, json};
use std::time::Duration;
use tokio::sync::Mutex;

const GOOGLE_TOKEN: &str = "https://oauth2.googleapis.com/token";

/// Firebase rejects anything longer. Apple keeps a notification for 30 days.
pub const LONGEST_STORAGE: TimeDelta = TimeDelta::days(28);

pub struct Providers {
    http: Client,
    google: Option<Provider>,
    apple: Option<Provider>,
}

struct Provider {
    issuer: String,
    key: EncodingKey,
    destination: Destination,
    cached: Mutex<Option<(i64, String)>>,
}

enum Destination {
    Firebase { project: String },
    Apple { key_id: String, sandbox: bool },
}

#[derive(Deserialize)]
struct ServiceAccount {
    client_email: String,
    private_key: String,
    project_id: String,
}

#[derive(Deserialize)]
struct AccessToken {
    access_token: String,
    expires_in: i64,
}

pub enum Outcome {
    Done,
    Retry,
    Unregistered,
}

fn configured(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

impl Providers {
    pub fn from_env() -> Result<Option<Self>> {
        let google = if let Some(account) = configured("FCM_SERVICE_ACCOUNT_BASE64") {
            let account: ServiceAccount =
                serde_json::from_slice(&BASE64_STANDARD.decode(account)?)?;
            let (_, der) = SecretDocument::from_pem(&account.private_key)?;
            let rsa = PrivateKeyInfo::try_from(der.as_bytes())?;
            Some(Provider {
                issuer: account.client_email,
                key: EncodingKey::from_rsa_der(rsa.private_key),
                destination: Destination::Firebase {
                    project: account.project_id,
                },
                cached: Mutex::default(),
            })
        } else {
            None
        };
        let apple = if let Some(pem) = configured("APNS_KEY_BASE64") {
            let bytes = BASE64_STANDARD.decode(pem)?;
            let (_, der) = SecretDocument::from_pem(std::str::from_utf8(&bytes)?)?;
            Some(Provider {
                issuer: configured("APNS_TEAM_ID").context("Missing APNS_TEAM_ID")?,
                key: EncodingKey::from_ec_der(der.as_bytes()),
                destination: Destination::Apple {
                    key_id: configured("APNS_KEY_ID").context("Missing APNS_KEY_ID")?,
                    sandbox: configured("APNS_SANDBOX").as_deref() == Some("true"),
                },
                cached: Mutex::default(),
            })
        } else {
            None
        };
        if google.is_none() && apple.is_none() {
            return Ok(None);
        }
        let http = Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Some(Self {
            http,
            google,
            apple,
        }))
    }

    /// A device that stays offline until `expires` never gets the notification.
    pub async fn send(
        &self,
        device: &PushRegistration,
        sealed: &str,
        expires: DateTime<Utc>,
    ) -> Outcome {
        let provider = match device.platform {
            PushPlatform::Android => self.google.as_ref(),
            _ => self.apple.as_ref(),
        };
        let Some(provider) = provider else {
            return Outcome::Done;
        };
        // Transport errors can contain the APNs URL, including its device token.
        match provider.send(&self.http, device, sealed, expires).await {
            Ok(response) => classify(response).await,
            Err(_) => {
                tracing::warn!("Push provider request failed");
                Outcome::Retry
            }
        }
    }
}

impl Provider {
    async fn bearer(&self, http: &Client) -> Result<String> {
        let mut cached = self.cached.lock().await;
        let now = Utc::now().timestamp();
        if let Some((until, token)) = cached.as_ref()
            && now < *until
        {
            return Ok(token.clone());
        }
        let (token, lifetime) = match &self.destination {
            Destination::Apple { key_id, .. } => {
                let mut header = Header::new(Algorithm::ES256);
                header.kid = Some(key_id.clone());
                let claims = json!({"iss": self.issuer, "iat": now});
                (encode(&header, &claims, &self.key)?, 3000)
            }
            Destination::Firebase { .. } => {
                let claims = json!({
                    "iss": self.issuer, "iat": now, "exp": now + 3600, "aud": GOOGLE_TOKEN,
                    "scope": "https://www.googleapis.com/auth/firebase.messaging"
                });
                let assertion = encode(&Header::new(Algorithm::RS256), &claims, &self.key)?;
                let token: AccessToken = http
                    .post(GOOGLE_TOKEN)
                    .form(&[
                        ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
                        ("assertion", assertion.as_str()),
                    ])
                    .send()
                    .await?
                    .error_for_status()?
                    .json()
                    .await?;
                (token.access_token, token.expires_in - 60)
            }
        };
        *cached = Some((now + lifetime, token.clone()));
        Ok(token)
    }

    async fn send(
        &self,
        http: &Client,
        device: &PushRegistration,
        sealed: &str,
        expires: DateTime<Utc>,
    ) -> Result<Response> {
        let now = Utc::now();
        let stored = storage_seconds(expires, now);
        let request = match &self.destination {
            Destination::Firebase { project } => http
                .post(format!(
                    "https://fcm.googleapis.com/v1/projects/{project}/messages:send"
                ))
                .json(&json!({"message": {
                    "token": device.token, "data": {"sealed": sealed},
                    "android": {"priority": "HIGH", "ttl": format!("{stored}s")}
                }})),
            Destination::Apple { sandbox, .. } => {
                let host = if *sandbox {
                    "api.sandbox.push.apple.com"
                } else {
                    "api.push.apple.com"
                };
                let topic = if matches!(device.platform, PushPlatform::IosDebug) {
                    "com.olauda.app.debug"
                } else {
                    "com.olauda.app"
                };
                http.post(format!("https://{host}/3/device/{}", device.token))
                    .header("apns-topic", topic)
                    .header("apns-push-type", "alert")
                    .header("apns-expiration", now.timestamp() + stored)
                    .json(&json!({
                        "aps": {"alert": {"body": "Olauda"}, "mutable-content": 1, "sound": "default"},
                        "sealed": sealed
                    }))
            }
        };
        Ok(request.bearer_auth(self.bearer(http).await?).send().await?)
    }
}

/// Firebase rejects a negative time as well.
fn storage_seconds(expires: DateTime<Utc>, now: DateTime<Utc>) -> i64 {
    (expires - now)
        .clamp(TimeDelta::zero(), LONGEST_STORAGE)
        .num_seconds()
}

async fn classify(response: Response) -> Outcome {
    let status = response.status();
    if status.is_success() {
        return Outcome::Done;
    }
    let body = response.json::<Value>().await.unwrap_or_default();
    if status == StatusCode::GONE
        || body["reason"] == "BadDeviceToken"
        || body["error"]["details"]
            .as_array()
            .is_some_and(|details| details.iter().any(|e| e["errorCode"] == "UNREGISTERED"))
    {
        return Outcome::Unregistered;
    }
    tracing::warn!(%status, "Push provider rejected notification");
    if status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS {
        Outcome::Retry
    } else {
        Outcome::Done
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_notification_is_stored_until_it_expires_but_no_longer_than_firebase_allows() {
        let now = Utc::now();
        assert_eq!(storage_seconds(now + TimeDelta::minutes(5), now), 300);
        assert_eq!(storage_seconds(now + TimeDelta::days(60), now), 2_419_200);
        assert_eq!(storage_seconds(now - TimeDelta::minutes(1), now), 0);
    }
}
