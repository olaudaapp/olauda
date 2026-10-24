//! Apple's push service (APNs), which reaches the iOS app. The API proves
//! who it is with a provider token, an ES256 JWT signed with the team's
//! APNs key. A notification carries only its ciphertext and a placeholder;
//! the app's notification service extension decrypts it and shows what it
//! says (ios/App/NotificationService).

use super::{delivery::Outcome, dto::PushService};
use crate::config::ApnsConfig;
use chrono::{DateTime, Utc};
use jsonwebtoken::{Algorithm, EncodingKey, Header};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};

const PRODUCTION: &str = "https://api.push.apple.com";
const SANDBOX: &str = "https://api.sandbox.push.apple.com";

/// Apple refuses a provider token older than an hour and one renewed more
/// often than every 20 minutes.
const TOKEN_LIFETIME: Duration = Duration::from_secs(40 * 60);

pub struct Apns {
    http: Client,
    team_id: String,
    key_id: String,
    key: EncodingKey,
    token: Mutex<Option<(String, Instant)>>,
}

/// One notification for one device.
pub struct ApnsNotification<'a> {
    pub service: PushService,
    pub device_token: &'a str,
    /// The app's bundle id.
    pub topic: &'a str,
    pub ciphertext: &'a str,
    /// Shown as it is if the extension cannot decrypt the notification.
    pub placeholder: &'a str,
    pub collapse_id: Option<&'a str>,
    pub expires_at: DateTime<Utc>,
}

#[derive(Serialize)]
struct Payload<'a> {
    aps: Aps<'a>,
    /// Read by NotificationService.swift.
    encrypted: &'a str,
}

#[derive(Serialize)]
struct Aps<'a> {
    alert: AlertBody<'a>,
    sound: &'static str,
    /// Hands the notification to the extension before it is shown.
    #[serde(rename = "mutable-content")]
    mutable_content: u8,
}

#[derive(Serialize)]
struct AlertBody<'a> {
    body: &'a str,
}

#[derive(Deserialize)]
struct Rejection {
    reason: String,
}

#[derive(Serialize)]
struct ProviderClaims<'a> {
    iss: &'a str,
    iat: i64,
}

impl Apns {
    pub fn new(http: Client, config: &ApnsConfig) -> Self {
        Self {
            http,
            team_id: config.team_id.clone(),
            key_id: config.key_id.clone(),
            key: EncodingKey::from_ec_der(&config.key_der),
            token: Mutex::new(None),
        }
    }

    pub async fn send(&self, notification: &ApnsNotification<'_>) -> Outcome {
        let token = match self.provider_token() {
            Ok(token) => token,
            Err(e) => {
                tracing::error!("APNs provider token could not be signed: {e}");
                return Outcome::Retry;
            }
        };
        let host = match notification.service {
            PushService::ApnsSandbox => SANDBOX,
            _ => PRODUCTION,
        };

        let mut request = self
            .http
            .post(format!("{host}/3/device/{}", notification.device_token))
            .bearer_auth(token)
            .header("apns-topic", notification.topic)
            .header("apns-push-type", "alert")
            .header("apns-priority", "10")
            .header(
                "apns-expiration",
                notification.expires_at.timestamp().to_string(),
            )
            .json(&Payload {
                aps: Aps {
                    alert: AlertBody {
                        body: notification.placeholder,
                    },
                    sound: "default",
                    mutable_content: 1,
                },
                encrypted: notification.ciphertext,
            });
        if let Some(collapse_id) = notification.collapse_id {
            request = request.header("apns-collapse-id", collapse_id);
        }

        let response = match request.send().await {
            Ok(response) => response,
            Err(e) => {
                tracing::warn!("APNs is unreachable: {e}");
                return Outcome::Retry;
            }
        };
        let status = response.status();
        if status.is_success() {
            return Outcome::Delivered;
        }

        let reason = response
            .json::<Rejection>()
            .await
            .map(|rejection| rejection.reason)
            .unwrap_or_default();
        if matches!(
            reason.as_str(),
            "ExpiredProviderToken" | "InvalidProviderToken"
        ) {
            *self.token.lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
        let outcome = outcome_of(status, &reason);
        if outcome == Outcome::Failed {
            tracing::warn!("APNs refused a notification: {status} {reason}");
        }
        outcome
    }

    /// The cached provider token, or a new one once it is due.
    fn provider_token(&self) -> Result<String, jsonwebtoken::errors::Error> {
        let mut cached = self.token.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((token, issued)) = cached.as_ref()
            && issued.elapsed() < TOKEN_LIFETIME
        {
            return Ok(token.clone());
        }

        let mut header = Header::new(Algorithm::ES256);
        header.kid = Some(self.key_id.clone());
        let claims = ProviderClaims {
            iss: &self.team_id,
            iat: Utc::now().timestamp(),
        };
        let token = jsonwebtoken::encode(&header, &claims, &self.key)?;
        *cached = Some((token.clone(), Instant::now()));
        Ok(token)
    }
}

/// What Apple's answer means for the delivery and the device
/// (developer.apple.com, "Handling notification responses from APNs").
fn outcome_of(status: StatusCode, reason: &str) -> Outcome {
    match (status.as_u16(), reason) {
        (410, _) | (400, "BadDeviceToken" | "DeviceTokenNotForTopic") => Outcome::Gone,
        (403, "ExpiredProviderToken" | "InvalidProviderToken") | (429, _) => Outcome::Retry,
        (500.., _) => Outcome::Retry,
        _ => Outcome::Failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_apple_disowns_end_the_device() {
        assert_eq!(outcome_of(StatusCode::GONE, "Unregistered"), Outcome::Gone);
        assert_eq!(
            outcome_of(StatusCode::BAD_REQUEST, "BadDeviceToken"),
            Outcome::Gone
        );
        assert_eq!(
            outcome_of(StatusCode::BAD_REQUEST, "DeviceTokenNotForTopic"),
            Outcome::Gone
        );
    }

    #[test]
    fn passing_trouble_is_retried_and_the_rest_dropped() {
        assert_eq!(
            outcome_of(StatusCode::FORBIDDEN, "ExpiredProviderToken"),
            Outcome::Retry
        );
        assert_eq!(
            outcome_of(StatusCode::TOO_MANY_REQUESTS, "TooManyRequests"),
            Outcome::Retry
        );
        assert_eq!(
            outcome_of(StatusCode::SERVICE_UNAVAILABLE, ""),
            Outcome::Retry
        );
        assert_eq!(
            outcome_of(StatusCode::PAYLOAD_TOO_LARGE, "PayloadTooLarge"),
            Outcome::Failed
        );
    }

    #[test]
    fn the_extension_gets_the_ciphertext_and_a_placeholder() {
        let payload = Payload {
            aps: Aps {
                alert: AlertBody {
                    body: "New notification",
                },
                sound: "default",
                mutable_content: 1,
            },
            encrypted: "abc",
        };

        assert_eq!(
            serde_json::to_value(payload).unwrap(),
            serde_json::json!({
                "aps": {
                    "alert": { "body": "New notification" },
                    "sound": "default",
                    "mutable-content": 1
                },
                "encrypted": "abc"
            })
        );
    }
}
