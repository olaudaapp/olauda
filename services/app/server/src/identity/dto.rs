use crate::{
    common::role::Role,
    user::dto::{CourseSelectionDto, PreferencesDto},
};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CurrentUserDto {
    pub id: Uuid,
    pub email: String,
    /// `superadmin` or `user`; group roles come with each group.
    pub role: Role,
    /// The courses the user takes, in every group.
    pub courses: Vec<CourseSelectionDto>,
    pub personalized: bool,
    pub mfa_enabled: bool,
    /// Accounts signed up with Google or Apple have no password until they
    /// set one.
    pub has_password: bool,
    pub preferences: PreferencesDto,
    /// The user's pseudonym, the same in every group.
    pub username: String,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(rename_all = "camelCase")]
pub struct LoginQuery {
    /// The app's path to open once signed in.
    pub return_to: Option<String>,
    /// Opens the sign-up instead of the sign-in, such as for an invite.
    #[serde(default)]
    pub sign_up: bool,
}

/// Where the authorization server sends the browser back (RFC 6749 section
/// 4.1.2, RFC 9207).
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct CallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub iss: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LogoutDto {
    /// Where the browser goes next, so the authorization server ends its
    /// sign-in as well.
    pub logout_url: String,
}
