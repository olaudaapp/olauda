//! Firebase Cloud Messaging (HTTP v1), which reaches the Android app. The API
//! signs in as the project's service account (OAuth 2.0 with a signed JWT,
//! RFC 7523) and sends data messages only, which Android hands to the app's
//! messaging service unread; it decrypts them and shows what they say
//! (MessagingService.java).

use super::delivery::Outcome;
use crate::config::FcmConfig;
use chrono::{DateTime, Utc};
use jsonwebtoken::{Algorithm, EncodingKey, Header};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

const SCOPE: &str = "https://www.googleapis.com/auth/firebase.messaging";
/// Google's access tokens last an hour; one is renewed well before.
const ASSERTION_LIFETIME: Duration = Duration::from_secs(60 * 60);
const RENEW_MARGIN: Duration = Duration::from_secs(5 * 60);

pub struct Fcm {
    http: Client,
    send_url: String,
    token_uri: String,
    client_email: String,
    key_id: String,
    key: EncodingKey,
    /// Held while a token is fetched, so concurrent sends share one.
    token: Mutex<Option<(String, Instant)>>,
}

/// One notification for one device.
pub struct FcmNotification<'a> {
    pub device_token: &'a str,
    pub ciphertext: &'a str,
    pub expires_at: DateTime<Utc>,
}

#[derive(Serialize)]
struct SendRequest<'a> {
    message: Message<'a>,
}

#[derive(Serialize)]
struct Message<'a> {
    token: &'a str,
    data: Data<'a>,
    android: AndroidConfig,
}

#[derive(Serialize)]
struct Data<'a> {
    /// Read by MessagingService.java.
    encrypted: &'a str,
}

#[derive(Serialize)]
struct AndroidConfig {
    /// Wakes the device, which a data message needs to be shown at once.
    priority: &'static str,
    ttl: String,
}

#[derive(Deserialize)]
struct ErrorReply {
    error: ErrorStatus,
}

#[derive(Deserialize)]
struct ErrorStatus {
    #[serde(default)]
    status: String,
    #[serde(default)]
    details: Vec<ErrorDetail>,
}

#[derive(Deserialize)]
struct ErrorDetail {
    #[serde(rename = "errorCode")]
    error_code: Option<String>,
}

#[derive(Serialize)]
struct Assertion<'a> {
    iss: &'a str,
    scope: &'static str,
    aud: &'a str,
    iat: i64,
    exp: i64,
}

#[derive(Deserialize)]
struct AccessToken {
    access_token: String,
    expires_in: u64,
}

impl Fcm {
    pub fn new(http: Client, config: &FcmConfig) -> Self {
        Self {
            http,
            send_url: format!(
                "https://fcm.googleapis.com/v1/projects/{}/messages:send",
                config.project_id
            ),
            token_uri: config.token_uri.clone(),
            client_email: config.client_email.clone(),
            key_id: config.private_key_id.clone(),
            key: EncodingKey::from_rsa_der(&config.private_key_der),
            token: Mutex::new(None),
        }
    }

    pub async fn send(&self, notification: &FcmNotification<'_>) -> Outcome {
        let token = match self.access_token().await {
            Ok(token) => token,
            Err(e) => {
                tracing::warn!("No access token for Firebase Cloud Messaging: {e}");
                return Outcome::Retry;
            }
        };
        let ttl = (notification.expires_at - Utc::now()).num_seconds().max(0);

        let response = self
            .http
            .post(&self.send_url)
            .bearer_auth(token)
            .json(&SendRequest {
                message: Message {
                    token: notification.device_token,
                    data: Data {
                        encrypted: notification.ciphertext,
                    },
                    android: AndroidConfig {
                        priority: "HIGH",
                        ttl: format!("{ttl}s"),
                    },
                },
            })
            .send()
            .await;
        let response = match response {
            Ok(response) => response,
            Err(e) => {
                tracing::warn!("Firebase Cloud Messaging is unreachable: {e}");
                return Outcome::Retry;
            }
        };

        let status = response.status();
        if status.is_success() {
            return Outcome::Delivered;
        }
        if status == StatusCode::UNAUTHORIZED {
            *self.token.lock().await = None;
        }
        let error_code = response
            .json::<ErrorReply>()
            .await
            .ok()
            .and_then(|reply| {
                reply
                    .error
                    .details
                    .into_iter()
                    .find_map(|detail| detail.error_code)
                    .or(Some(reply.error.status))
            })
            .unwrap_or_default();

        let outcome = outcome_of(status, &error_code);
        if outcome == Outcome::Failed {
            tracing::warn!("Firebase Cloud Messaging refused a message: {status} {error_code}");
        }
        outcome
    }

    async fn access_token(&self) -> Result<String, FetchError> {
        let mut cached = self.token.lock().await;
        if let Some((token, renew_at)) = cached.as_ref()
            && Instant::now() < *renew_at
        {
            return Ok(token.clone());
        }

        let now = Utc::now().timestamp();
        let mut header = Header::new(Algorithm::RS256);
        header.kid = Some(self.key_id.clone());
        let assertion = jsonwebtoken::encode(
            &header,
            &Assertion {
                iss: &self.client_email,
                scope: SCOPE,
                aud: &self.token_uri,
                iat: now,
                exp: now + ASSERTION_LIFETIME.as_secs() as i64,
            },
            &self.key,
        )?;

        let granted: AccessToken = self
            .http
            .post(&self.token_uri)
            .form(&[
                ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
                ("assertion", assertion.as_str()),
            ])
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;

        let lifetime = Duration::from_secs(granted.expires_in).saturating_sub(RENEW_MARGIN);
        *cached = Some((granted.access_token.clone(), Instant::now() + lifetime));
        Ok(granted.access_token)
    }
}

#[derive(Debug, thiserror::Error)]
enum FetchError {
    #[error(transparent)]
    Signing(#[from] jsonwebtoken::errors::Error),
    #[error(transparent)]
    Http(#[from] reqwest::Error),
}

/// What Google's answer means for the delivery and the device
/// (firebase.google.com, "FCM error codes").
fn outcome_of(status: StatusCode, error_code: &str) -> Outcome {
    match (status.as_u16(), error_code) {
        (_, "UNREGISTERED" | "SENDER_ID_MISMATCH") | (404, _) => Outcome::Gone,
        (401 | 429, _) | (500.., _) => Outcome::Retry,
        _ => Outcome::Failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_google_disowns_end_the_device() {
        assert_eq!(
            outcome_of(StatusCode::NOT_FOUND, "UNREGISTERED"),
            Outcome::Gone
        );
        assert_eq!(
            outcome_of(StatusCode::FORBIDDEN, "SENDER_ID_MISMATCH"),
            Outcome::Gone
        );
    }

    #[test]
    fn passing_trouble_is_retried_and_the_rest_dropped() {
        assert_eq!(
            outcome_of(StatusCode::TOO_MANY_REQUESTS, "QUOTA_EXCEEDED"),
            Outcome::Retry
        );
        assert_eq!(outcome_of(StatusCode::UNAUTHORIZED, ""), Outcome::Retry);
        assert_eq!(
            outcome_of(StatusCode::SERVICE_UNAVAILABLE, "UNAVAILABLE"),
            Outcome::Retry
        );
        assert_eq!(
            outcome_of(StatusCode::BAD_REQUEST, "INVALID_ARGUMENT"),
            Outcome::Failed
        );
    }

    #[test]
    fn messages_carry_data_only() {
        let request = SendRequest {
            message: Message {
                token: "device",
                data: Data { encrypted: "abc" },
                android: AndroidConfig {
                    priority: "HIGH",
                    ttl: "60s".to_owned(),
                },
            },
        };

        assert_eq!(
            serde_json::to_value(request).unwrap(),
            serde_json::json!({
                "message": {
                    "token": "device",
                    "data": { "encrypted": "abc" },
                    "android": { "priority": "HIGH", "ttl": "60s" }
                }
            })
        );
    }
}
