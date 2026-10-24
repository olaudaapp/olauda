use crate::{auth::dto::must_be_accepted, common::locale::Locale};
use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSignUpDto {
    #[validate(custom(function = "must_be_accepted"))]
    pub accepted_terms: bool,
    /// The language the auth client shows, for the account's emails.
    #[serde(default)]
    pub language: Locale,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ProviderSignInQuery {
    /// The authorization request the sign-in is for.
    pub request: Option<Uuid>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct OAuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}

/// Apple's answer, which it posts back (`response_mode=form_post`). Its ID
/// token and the user's name are left out: the ID token is fetched with the
/// code, and no name is asked for.
#[derive(Debug, Deserialize, ToSchema)]
pub struct AppleAnswerForm {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}
