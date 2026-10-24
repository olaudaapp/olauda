use crate::{auth::sign_in_methods::SignInMethods, oauth::provider::IdentityProvider};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

/// What the app hands over to the authorization server. Each is a page there
/// that takes whatever the user enters for it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum AccountAction {
    /// Confirms who the user is, for an action the app then repeats.
    Confirm,
    /// Changes the password, or sets a first one.
    Password,
    /// Turns on two-factor authentication.
    TwoFactor,
    /// Replaces the recovery codes.
    RecoveryCodes,
    /// Adds a passkey.
    Passkey,
    /// Links a Google account.
    Google,
    /// Links an Apple Account.
    Apple,
}

impl AccountAction {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Confirm => "confirm",
            Self::Password => "password",
            Self::TwoFactor => "two-factor",
            Self::RecoveryCodes => "recovery-codes",
            Self::Passkey => "passkey",
            Self::Google => "google",
            Self::Apple => "apple",
        }
    }

    pub fn parse(stored: &str) -> Option<Self> {
        [
            Self::Confirm,
            Self::Password,
            Self::TwoFactor,
            Self::RecoveryCodes,
            Self::Passkey,
            Self::Google,
            Self::Apple,
        ]
        .into_iter()
        .find(|action| action.as_str() == stored)
    }

    /// Whether the session has to be confirmed for the action, as for any new
    /// way into the account. The password is the exception: changing it asks
    /// for the current one, and setting a first one for an emailed code.
    pub const fn needs_confirmation(self) -> bool {
        !matches!(self, Self::Password)
    }
}

/// Where the outcome of an account action goes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", tag = "to")]
pub enum AccountActionReturn {
    /// The app window that opened the page, which gets the outcome as a
    /// message; the page then closes.
    Opener,
    /// An address on the app's origin, which gets the outcome in its query:
    /// a page of the web app, or the link a native app is opened with.
    Link { url: String },
}

/// The API asks for an account action on the user's behalf.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StartAccountActionDto {
    pub action: AccountAction,
    pub return_to: AccountActionReturn,
}

/// The page that takes the action; it works once, for a few minutes.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActionLinkDto {
    pub url: String,
}

#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct OpenAccountActionQuery {
    pub ticket: String,
}

/// What the page of an account action shows.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActionStateDto {
    pub action: AccountAction,
    pub email: String,
    pub methods: SignInMethods,
    /// The user confirms who they are before the action, or as the action.
    pub confirmation_due: bool,
    /// The provider that confirmed the user while the account's second
    /// factor is due.
    pub second_factor_due: Option<IdentityProvider>,
}

/// How the user left the page.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum AccountActionOutcome {
    Done,
    Cancelled,
}

impl AccountActionOutcome {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Done => "done",
            Self::Cancelled => "cancelled",
        }
    }
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ExitAccountActionDto {
    pub outcome: AccountActionOutcome,
}

/// Where the page sends the outcome; a link already carries it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountActionExitDto {
    pub action: AccountAction,
    pub outcome: AccountActionOutcome,
    pub return_to: AccountActionReturn,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_action_reads_back_from_its_stored_name() {
        for action in [
            AccountAction::Confirm,
            AccountAction::Password,
            AccountAction::TwoFactor,
            AccountAction::RecoveryCodes,
            AccountAction::Passkey,
            AccountAction::Google,
            AccountAction::Apple,
        ] {
            assert_eq!(AccountAction::parse(action.as_str()), Some(action));
            assert_eq!(
                serde_json::to_value(action).unwrap(),
                serde_json::Value::from(action.as_str())
            );
        }
        assert_eq!(AccountAction::parse("two_factor"), None);
    }

    #[test]
    fn returns_name_their_target() {
        let link = AccountActionReturn::Link {
            url: "https://app.example.com/settings".to_owned(),
        };
        assert_eq!(
            serde_json::to_value(&link).unwrap(),
            serde_json::json!({ "to": "link", "url": "https://app.example.com/settings" })
        );
        assert_eq!(
            serde_json::to_value(AccountActionReturn::Opener).unwrap(),
            serde_json::json!({ "to": "opener" })
        );
    }
}
