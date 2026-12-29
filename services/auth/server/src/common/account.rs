//! The account settings: what the app shows and the API passes on to this
//! server (sign-in methods, two-factor authentication, passkeys, Google,
//! Apple, sessions), and what the user enters for them on the pages of account
//! actions here (passwords, codes, passkeys). The API keeps copies of the
//! types it passes on and checks them against `openapi.json`, so a change to
//! those is a change of the service API.

use crate::common::app_build::AppPlatform;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::{Validate, ValidationError, ValidationErrors};
use webauthn_rs_proto::{
    PublicKeyCredential, PublicKeyCredentialCreationOptions, PublicKeyCredentialRequestOptions,
    RegisterPublicKeyCredential,
};

const TOTP_DIGITS: usize = 6;
/// Generous for a ten-symbol code typed with spaces or dashes.
const RECOVERY_CODE_MAX_CHARS: usize = 32;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SignInMethods {
    pub password: bool,
    pub passkeys: usize,
    pub google: bool,
    pub apple: bool,
    /// Not a way to sign in, but what each of them asks for in addition.
    pub two_factor: bool,
}

/// A code as it is mailed: six digits, quick to read off a phone and type on
/// another device. Anything else is rejected before it can cost a guess.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "String", into = "String")]
#[schema(value_type = String, pattern = "^[0-9]{6}$")]
pub struct EmailCode(String);

impl EmailCode {
    const LENGTH: usize = 6;

    pub fn generate() -> Self {
        Self(format!("{:06}", rand::random_range(0..1_000_000)))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Comparing digests takes the same time wherever the inputs first differ.
    pub fn matches(&self, stored: &str) -> bool {
        Sha256::digest(self.0.as_bytes()) == Sha256::digest(stored.as_bytes())
    }
}

impl TryFrom<String> for EmailCode {
    type Error = &'static str;

    fn try_from(code: String) -> Result<Self, Self::Error> {
        if code.len() == Self::LENGTH && code.bytes().all(|b| b.is_ascii_digit()) {
            Ok(Self(code))
        } else {
            Err("a code consists of six digits")
        }
    }
}

impl From<EmailCode> for String {
    fn from(code: EmailCode) -> Self {
        code.0
    }
}

/// Codes are secrets, so they never reach a log.
impl fmt::Debug for EmailCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("EmailCode(..)")
    }
}

/// What the user offers as their second factor, sent as `{ "code": "…" }` or
/// `{ "recoveryCode": "…" }`.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum SecondFactorProof {
    Code(String),
    RecoveryCode(String),
}

impl SecondFactorProof {
    /// The factor as the security log names it.
    pub const fn factor(&self) -> &'static str {
        match self {
            Self::Code(_) => "authenticator_app",
            Self::RecoveryCode(_) => "recovery_code",
        }
    }
}

impl Validate for SecondFactorProof {
    fn validate(&self) -> Result<(), ValidationErrors> {
        let (field, valid) = match self {
            Self::Code(code) => ("code", code.chars().count() == TOTP_DIGITS),
            Self::RecoveryCode(code) => (
                "recoveryCode",
                code.chars().count() <= RECOVERY_CODE_MAX_CHARS,
            ),
        };

        if valid {
            return Ok(());
        }

        let mut errors = ValidationErrors::new();
        errors.add(field, ValidationError::new("length"));
        Err(errors)
    }
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordDto {
    #[validate(length(min = 1, max = 255))]
    pub current_password: String,

    #[validate(length(max = 255))]
    pub new_password: String,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetPasswordDto {
    pub code: EmailCode,

    #[validate(length(max = 255))]
    pub new_password: String,
}

/// Asks for a code at the address the account is to get.
#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RequestEmailChangeDto {
    #[validate(email, length(max = 254))]
    pub email: String,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ChangeEmailDto {
    #[validate(email, length(max = 254))]
    pub email: String,

    pub code: EmailCode,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    pub family_id: Uuid,
    pub issued_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    pub user_agent: Option<String>,
    pub ip_address: Option<String>,
    pub location: Option<IpLocation>,
    /// Unset for a session on the web.
    pub app: Option<SessionApp>,
}

/// The native app a session runs in, as the app names itself.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionApp {
    pub platform: AppPlatform,
    /// As of the session's last refresh; unset for app versions that do not
    /// name theirs yet.
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IpLocation {
    pub city: Option<String>,
    pub country: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionListDto {
    pub sessions: Vec<SessionInfo>,
    /// The session the request was made in.
    pub current_family_id: Uuid,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MfaCodeDto {
    #[validate(length(equal = 6))]
    pub code: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MfaStatusDto {
    pub mfa_enabled: bool,
    /// Only while two-factor authentication is on.
    pub recovery_codes_left: Option<usize>,
}

/// A new authenticator secret, valid until confirmed with a code from it.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MfaSetupDto {
    pub otpauth_url: String,
    /// Base32, for typing into an authenticator app by hand.
    pub secret: String,
    pub expires_at: DateTime<Utc>,
}

/// Shown this once; only their hashes are stored.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryCodesDto {
    pub recovery_codes: Vec<String>,
}

// The WebAuthn structures are the browser's own JSON forms. They are left
// untyped in the description and typed in the client by the WebAuthn library
// that hands them to the browser.

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct FinishRegistrationDto {
    pub name: String,
    #[schema(value_type = Value)]
    pub credential: RegisterPublicKeyCredential,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RenamePasskeyDto {
    pub name: String,
}

/// A started passkey check: the options for the browser and the id to finish
/// it with.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyChallengeDto {
    pub challenge_id: Uuid,
    #[schema(value_type = Value)]
    pub options: PublicKeyCredentialRequestOptions,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyRegistrationDto {
    #[schema(value_type = Value)]
    pub options: PublicKeyCredentialCreationOptions,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeySummary {
    pub id: Uuid,
    pub name: String,
    pub created_at: DateTime<Utc>,
    pub last_used_at: Option<DateTime<Utc>>,
    /// Base64url, as the browser reports it, so the client can tell the
    /// passkey manager which credentials still exist.
    pub credential_id: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyList {
    pub passkeys: Vec<PasskeySummary>,
    pub rp_id: String,
    /// The user handle the passkeys carry, base64url-encoded.
    pub user_handle: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LinkedProviderDto {
    pub provider: String,
    /// The address the provider account belongs to.
    pub email: String,
}

#[derive(Debug, Serialize, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasswordReauthDto {
    #[validate(length(min = 1, max = 255))]
    pub password: String,
    /// Required when the account has two-factor authentication on.
    #[validate(nested)]
    pub second_factor: Option<SecondFactorProof>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PasskeyReauthDto {
    pub challenge_id: Uuid,
    #[schema(value_type = Value)]
    pub credential: PublicKeyCredential,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(code: &str) -> Result<EmailCode, &'static str> {
        EmailCode::try_from(code.to_owned())
    }

    #[test]
    fn generated_codes_are_six_digits() {
        for _ in 0..1_000 {
            let code = EmailCode::generate();
            assert_eq!(parse(code.as_str()), Ok(code));
        }
    }

    #[test]
    fn only_six_digits_are_a_code() {
        assert!(parse("012345").is_ok());
        for malformed in ["", "12345", "1234567", "12345a", "A1B2C3", " 12345"] {
            assert!(parse(malformed).is_err(), "{malformed:?} was accepted");
        }
    }

    #[test]
    fn a_code_matches_only_itself() {
        let code = parse("012345").unwrap();
        assert!(code.matches("012345"));
        assert!(!code.matches("012346"));
        assert!(!code.matches("12345"));
    }

    #[test]
    fn an_email_code_round_trips_for_the_service_call() {
        let code = EmailCode::generate();
        let json = serde_json::to_string(&code).unwrap();
        assert_eq!(serde_json::from_str::<EmailCode>(&json).unwrap(), code);
    }

    fn proof(json: &str) -> SecondFactorProof {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn proofs_are_told_apart_by_their_key() {
        assert!(matches!(
            proof(r#"{"code":"123456"}"#),
            SecondFactorProof::Code(_)
        ));
        assert!(matches!(
            proof(r#"{"recoveryCode":"ABCDE-FGHJK"}"#),
            SecondFactorProof::RecoveryCode(_)
        ));
        assert!(serde_json::from_str::<SecondFactorProof>(r#"{"other":"x"}"#).is_err());
    }

    #[test]
    fn authenticator_codes_must_have_six_symbols() {
        assert!(proof(r#"{"code":"123456"}"#).validate().is_ok());
        assert!(proof(r#"{"code":"12345"}"#).validate().is_err());
        assert!(proof(r#"{"code":"1234567"}"#).validate().is_err());
    }

    #[test]
    fn recovery_codes_are_bounded_in_length() {
        assert!(
            proof(r#"{"recoveryCode":"ABCDE-FGHJK"}"#)
                .validate()
                .is_ok()
        );
        let long = format!(r#"{{"recoveryCode":"{}"}}"#, "A".repeat(33));
        assert!(proof(&long).validate().is_err());
    }
}
