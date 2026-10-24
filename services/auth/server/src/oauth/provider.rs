//! The identity providers an account can sign in with. Both speak OpenID
//! Connect with the authorization code flow; what differs is where they
//! live, how this server authenticates to them and how they answer.

use crate::{
    account_actions::dto::AccountAction, auth::sign_in_methods::SignInMethod,
    common::email::SecurityNotice, security_log::SecurityEventKind,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum IdentityProvider {
    Google,
    Apple,
}

impl IdentityProvider {
    /// As `oauth_accounts.provider` stores it, and as the routes and the
    /// result parameters name it.
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Apple => "apple",
        }
    }

    pub fn parse(stored: &str) -> Option<Self> {
        [Self::Google, Self::Apple]
            .into_iter()
            .find(|provider| provider.as_str() == stored)
    }

    /// For messages meant for debugging, never for the user.
    pub const fn name(self) -> &'static str {
        match self {
            Self::Google => "Google",
            Self::Apple => "Apple",
        }
    }

    pub const fn sign_in_method(self) -> SignInMethod {
        match self {
            Self::Google => SignInMethod::Google,
            Self::Apple => SignInMethod::Apple,
        }
    }

    /// The account action that links the provider.
    pub const fn link_action(self) -> AccountAction {
        match self {
            Self::Google => AccountAction::Google,
            Self::Apple => AccountAction::Apple,
        }
    }

    pub const fn linked_event(self) -> SecurityEventKind {
        match self {
            Self::Google => SecurityEventKind::GoogleLinked,
            Self::Apple => SecurityEventKind::AppleLinked,
        }
    }

    pub const fn unlinked_event(self) -> SecurityEventKind {
        match self {
            Self::Google => SecurityEventKind::GoogleUnlinked,
            Self::Apple => SecurityEventKind::AppleUnlinked,
        }
    }

    pub const fn linked_notice(self) -> SecurityNotice {
        match self {
            Self::Google => SecurityNotice::GoogleLinked,
            Self::Apple => SecurityNotice::AppleLinked,
        }
    }

    pub const fn unlinked_notice(self) -> SecurityNotice {
        match self {
            Self::Google => SecurityNotice::GoogleUnlinked,
            Self::Apple => SecurityNotice::AppleUnlinked,
        }
    }

    /// The provider's identity is linked to another account already.
    pub const fn account_taken_reason(self) -> &'static str {
        match self {
            Self::Google => "google_account_taken",
            Self::Apple => "apple_account_taken",
        }
    }

    /// A confirmation came from an identity the account is not linked to.
    pub const fn account_mismatch_reason(self) -> &'static str {
        match self {
            Self::Google => "google_account_mismatch",
            Self::Apple => "apple_account_mismatch",
        }
    }

    pub const fn authorization_endpoint(self) -> &'static str {
        match self {
            Self::Google => "https://accounts.google.com/o/oauth2/v2/auth",
            Self::Apple => "https://appleid.apple.com/auth/authorize",
        }
    }

    pub const fn token_endpoint(self) -> &'static str {
        match self {
            Self::Google => "https://oauth2.googleapis.com/token",
            Self::Apple => "https://appleid.apple.com/auth/token",
        }
    }

    /// The `iss` values the provider's ID tokens carry.
    pub const fn issuers(self) -> &'static [&'static str] {
        match self {
            Self::Google => &["accounts.google.com", "https://accounts.google.com"],
            Self::Apple => &["https://appleid.apple.com"],
        }
    }

    /// What the authorization request asks for beyond the code flow itself:
    /// only the email address, never a name.
    pub const fn authorization_params(self) -> &'static [(&'static str, &'static str)] {
        match self {
            Self::Google => &[
                ("scope", "openid email"),
                ("access_type", "online"),
                ("prompt", "select_account"),
            ],
            // Apple answers a request for any scope only with a form it
            // posts back.
            Self::Apple => &[("scope", "email"), ("response_mode", "form_post")],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_provider_reads_back_from_its_stored_name() {
        for provider in [IdentityProvider::Google, IdentityProvider::Apple] {
            assert_eq!(IdentityProvider::parse(provider.as_str()), Some(provider));
            assert_eq!(
                serde_json::to_value(provider).unwrap(),
                serde_json::Value::from(provider.as_str())
            );
        }
        assert_eq!(IdentityProvider::parse("Google"), None);
    }
}
