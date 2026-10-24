use crate::{auth::dto::must_be_accepted, common::locale::Locale};
use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSignUpDto {
    #[validate(custom(function = "must_be_accepted"))]
    pub accepted_terms: bool,
    /// The language the auth client shows, for the account's emails.
    #[serde(default)]
    pub language: Locale,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct GoogleSignInQuery {
    /// The authorization request the sign-in is for.
    pub request: Option<Uuid>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct GoogleTicketQuery {
    pub ticket: String,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct OAuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}
