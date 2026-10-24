//! The platform switches superadmins set in the API, mirrored here: sign-ups
//! can be paused, and shutdown closes them as well.

use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;

/// What the auth client needs to know before anyone signs in.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccessStatusDto {
    pub registration_open: bool,
    pub shutdown: bool,
}

pub async fn status(db: &PgPool) -> AppResult<AccessStatusDto> {
    let row = sqlx::query!(r#"SELECT registration_paused, shutdown FROM access_controls"#)
        .fetch_one(db)
        .await?;

    Ok(AccessStatusDto {
        registration_open: !row.registration_paused && !row.shutdown,
        shutdown: row.shutdown,
    })
}

pub async fn ensure_registration_open(db: &PgPool) -> AppResult<()> {
    if status(db).await?.registration_open {
        Ok(())
    } else {
        Err(AppError::RegistrationPaused)
    }
}
