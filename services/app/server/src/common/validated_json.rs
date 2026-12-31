use crate::error::{AppError, AppResult};
use axum::{
    Json,
    extract::{FromRequest, Request, rejection::JsonRejection},
};
use serde::de::DeserializeOwned;
use validator::Validate;

/// Names the fields that do not pass the DTO's `validate()`.
pub fn validated(dto: &impl Validate) -> AppResult<()> {
    dto.validate().map_err(|e| {
        AppError::Validation(e.field_errors().keys().map(ToString::to_string).collect())
    })
}

/// `Json<T>` that runs the DTO's `validate()` before the handler sees it, so
/// handlers never carry validation boilerplate.
pub struct ValidatedJson<T>(pub T);

impl<T, S> FromRequest<S> for ValidatedJson<T>
where
    T: DeserializeOwned + Validate,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(value) = Json::<T>::from_request(req, state)
            .await
            .map_err(|e: JsonRejection| AppError::BadRequest(e.body_text()))?;

        validated(&value)?;
        Ok(ValidatedJson(value))
    }
}
