//! The devices that receive an account's notifications: one per session of
//! the native app, so a device stops receiving them when its session ends.

use super::{
    dto::{NativeApp, PushService, RegisterPushDeviceDto},
    encryption::DeviceKey,
};
use crate::{
    common::sealed::SealingKey,
    error::{AppError, AppResult},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use sqlx::{PgExecutor, PgPool};
use uuid::Uuid;

/// A native session lasts a week unused: the authorization server's refresh
/// token expires when it is not refreshed for that long. A device the app has
/// not registered again within it has no session anymore.
pub const DEVICE_TTL_DAYS: i32 = 7;

/// Apple's and Google's tokens are opaque and change length over time, but
/// stay far below this.
const MAX_TOKEN_LEN: usize = 4096;

/// A device's registration, checked and with its secret sealed for storage.
pub struct DeviceRegistration {
    service: PushService,
    app: NativeApp,
    token: String,
    public_key: Vec<u8>,
    sealed_auth_secret: String,
}

impl DeviceRegistration {
    pub fn new(dto: RegisterPushDeviceDto, secrets: &SealingKey) -> AppResult<Self> {
        let token_fits = !dto.token.is_empty()
            && dto.token.len() <= MAX_TOKEN_LEN
            && dto
                .token
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b':'));
        if !token_fits {
            return Err(AppError::bad_request("The push token is malformed."));
        }

        let public_key = BASE64_URL_SAFE_NO_PAD.decode(&dto.public_key).ok();
        let auth_secret = BASE64_URL_SAFE_NO_PAD.decode(&dto.auth_secret).ok();
        let (Some(public_key), Some(auth_secret)) = (public_key, auth_secret) else {
            return Err(AppError::bad_request(
                "The notification key is not in base64url.",
            ));
        };
        if DeviceKey::new(&public_key, &auth_secret).is_none() {
            return Err(AppError::bad_request(
                "The notification key is not a P-256 key with a 16-byte secret.",
            ));
        }

        Ok(Self {
            service: dto.service,
            app: dto.app,
            token: dto.token,
            public_key,
            sealed_auth_secret: secrets.seal(&auth_secret),
        })
    }
}

/// Makes the device the session's own, or renews it. A token moves along when
/// the device signs in again, possibly to another account, so whoever held
/// it before no longer receives anything on it.
pub async fn register(
    db: &PgPool,
    user_id: Uuid,
    session_id: Uuid,
    device: DeviceRegistration,
) -> AppResult<()> {
    let mut tx = db.begin().await?;

    sqlx::query!(
        r#"DELETE FROM push_devices WHERE token = $1 AND session_id <> $2"#,
        device.token,
        session_id
    )
    .execute(&mut *tx)
    .await?;

    // No view shows the devices, so nothing is announced.
    sqlx::query!(
        r#"INSERT INTO push_devices (user_id, session_id, service, app, token, public_key, auth_secret)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (session_id) DO UPDATE SET
             service = EXCLUDED.service,
             app = EXCLUDED.app,
             token = EXCLUDED.token,
             public_key = EXCLUDED.public_key,
             auth_secret = EXCLUDED.auth_secret,
             last_seen_at = now()
           WHERE push_devices.user_id = EXCLUDED.user_id"#,
        user_id,
        session_id,
        device.service as PushService,
        device.app as NativeApp,
        device.token,
        device.public_key,
        device.sealed_auth_secret
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

/// The session's device receives nothing anymore.
pub async fn unregister(db: impl PgExecutor<'_>, session_id: Uuid) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM push_devices WHERE session_id = $1"#,
        session_id
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Sessions that ended at the authorization server take their devices along.
pub async fn forget_sessions(db: impl PgExecutor<'_>, sessions: &[Uuid]) -> AppResult<()> {
    if sessions.is_empty() {
        return Ok(());
    }
    sqlx::query!(
        r#"DELETE FROM push_devices WHERE session_id = ANY($1)"#,
        sessions
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Devices whose session ran out unused, which no notice announces.
pub async fn forget_unseen(db: impl PgExecutor<'_>) -> sqlx::Result<()> {
    sqlx::query!(
        r#"DELETE FROM push_devices WHERE last_seen_at < now() - make_interval(days => $1)"#,
        DEVICE_TTL_DAYS
    )
    .execute(db)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PUBLIC_KEY: &str =
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    const AUTH_SECRET: &str = "BTBZMqHH6r4Tts7J_aSIgg";

    fn registration(
        token: &str,
        public_key: &str,
        auth_secret: &str,
    ) -> AppResult<DeviceRegistration> {
        DeviceRegistration::new(
            RegisterPushDeviceDto {
                service: PushService::Fcm,
                app: NativeApp::Store,
                token: token.to_owned(),
                public_key: public_key.to_owned(),
                auth_secret: auth_secret.to_owned(),
            },
            &SealingKey::derive("secret", "test"),
        )
    }

    #[test]
    fn accepts_the_tokens_of_both_services() {
        let apns = "a1b2c3d4".repeat(8);
        let fcm = "dGVzdA:APA91bH-x_y";
        assert!(registration(&apns, PUBLIC_KEY, AUTH_SECRET).is_ok());
        assert!(registration(fcm, PUBLIC_KEY, AUTH_SECRET).is_ok());
    }

    #[test]
    fn refuses_malformed_tokens_and_keys() {
        assert!(registration("", PUBLIC_KEY, AUTH_SECRET).is_err());
        assert!(registration("a token", PUBLIC_KEY, AUTH_SECRET).is_err());
        assert!(registration(&"a".repeat(MAX_TOKEN_LEN + 1), PUBLIC_KEY, AUTH_SECRET).is_err());
        assert!(registration("token", "not base64!", AUTH_SECRET).is_err());
        assert!(registration("token", PUBLIC_KEY, "c2hvcnQ").is_err());
        assert!(registration("token", &PUBLIC_KEY[..40], AUTH_SECRET).is_err());
    }

    #[test]
    fn the_secret_is_stored_sealed() {
        let secrets = SealingKey::derive("secret", "test");
        let device = registration("token", PUBLIC_KEY, AUTH_SECRET).unwrap();

        assert_eq!(
            secrets.open(&device.sealed_auth_secret).unwrap(),
            BASE64_URL_SAFE_NO_PAD.decode(AUTH_SECRET).unwrap()
        );
    }
}
