//! The identity providers an account can sign in with: Google and Apple.
//! Both are OpenID Connect providers reached by the authorization code flow;
//! what differs between them is kept here.

use crate::{
    account_actions::dto::AccountAction, auth::sign_in_methods::SignInMethod,
    common::email::SecurityNotice, security_log::SecurityEventKind,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Google or Apple.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Provider {
    Google,
    Apple,
}

impl Provider {
    /// As `oauth_accounts.provider` stores it, and as it appears in the
    /// routes and the results a round trip reports.
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Apple => "apple",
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

    /// The security log's metadata key for the provider's email address.
    pub const fn email_metadata_key(self) -> &'static str {
        match self {
            Self::Google => "googleEmail",
            Self::Apple => "appleEmail",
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

    /// Whether `iss` of an ID token names the provider.
    pub fn issued(self, iss: &str) -> bool {
        match self {
            Self::Google => iss == "accounts.google.com" || iss == "https://accounts.google.com",
            Self::Apple => iss == APPLE_ISSUER,
        }
    }

    /// What the authorization request asks for besides the code. Apple sends
    /// the answer as a form post whenever the email is asked for.
    pub const fn extra_authorization_params(self) -> &'static [(&'static str, &'static str)] {
        match self {
            Self::Google => &[
                ("scope", "openid email"),
                ("access_type", "online"),
                ("prompt", "select_account"),
            ],
            Self::Apple => &[("scope", "email"), ("response_mode", "form_post")],
        }
    }

    pub fn parse(stored: &str) -> Option<Self> {
        [Self::Google, Self::Apple]
            .into_iter()
            .find(|provider| provider.as_str() == stored)
    }
}

/// The `iss` of Apple's ID tokens, and the `aud` of the client secret.
pub const APPLE_ISSUER: &str = "https://appleid.apple.com";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_provider_reads_back_from_its_stored_name() {
        for provider in [Provider::Google, Provider::Apple] {
            assert_eq!(Provider::parse(provider.as_str()), Some(provider));
            assert_eq!(provider.sign_in_method().as_str(), provider.as_str());
            assert_eq!(provider.link_action().as_str(), provider.as_str());
        }
        assert_eq!(Provider::parse("github"), None);
    }

    #[test]
    fn id_tokens_must_come_from_the_provider_asked() {
        assert!(Provider::Google.issued("https://accounts.google.com"));
        assert!(Provider::Apple.issued("https://appleid.apple.com"));
        assert!(!Provider::Apple.issued("https://accounts.google.com"));
        assert!(!Provider::Google.issued("https://appleid.apple.com"));
    }
}
