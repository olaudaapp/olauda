use super::provider::Provider;
use crate::{auth::dto::must_be_accepted, common::locale::Locale};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// A sign-up with Google or Apple that waits for the user to accept the terms.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PendingProviderSignUpDto {
    pub provider: Provider,
    /// The address no account uses yet. Missing when Apple hides the user's
    /// own: they would not recognize the one it made up.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
}

/// Finishes a sign-up with Google or Apple.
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

/// The provider's answer: Google's in the query, Apple's as a form post
/// (which this server turns into a query).
#[derive(Debug, Deserialize, IntoParams, ToSchema)]
#[into_params(parameter_in = Query)]
pub struct OAuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}
