use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

/// A client registration request (RFC 7591 section 2). Other metadata an
/// assistant sends, such as its logo or homepage, is ignored, and so is the
/// authentication method it asks for: assistants are registered as public
/// clients, which the answer says.
#[derive(Debug, Deserialize, ToSchema)]
pub struct ClientRegistrationRequest {
    pub redirect_uris: Vec<String>,
    pub client_name: Option<String>,
    pub grant_types: Option<Vec<String>>,
    pub response_types: Option<Vec<String>>,
}

/// The registered client (RFC 7591 section 3.2.1).
#[derive(Debug, Serialize, ToSchema)]
pub struct ClientRegistrationResponse {
    pub client_id: String,
    /// Seconds since the epoch.
    pub client_id_issued_at: i64,
    pub client_name: String,
    pub redirect_uris: Vec<String>,
    pub grant_types: Vec<&'static str>,
    pub response_types: Vec<&'static str>,
    pub token_endpoint_auth_method: &'static str,
}

/// RFC 7591 section 3.2.2.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum RegistrationErrorCode {
    InvalidRedirectUri,
    InvalidClientMetadata,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct RegistrationErrorDto {
    pub error: RegistrationErrorCode,
    pub error_description: &'static str,
}

/// What the auth client shows the user before they connect an assistant.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConsentRequestDto {
    /// The name the assistant registered with, which it chose itself.
    pub agent_name: String,
    /// Where the connection goes: the host of the redirect URI, or the scheme
    /// of the app that receives it.
    pub redirect_host: String,
    /// The assistant asks to change things too, not only to read.
    pub write_requested: bool,
    /// The account being connected.
    pub email: String,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConsentDecisionDto {
    pub allow: bool,
    /// Lets the assistant change things; only honored when it asked to.
    #[serde(default)]
    pub allow_write: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConsentOutcomeDto {
    /// Where the browser goes next: the assistant, with a code or the refusal.
    pub redirect_to: String,
}

/// An AI assistant connected to the account.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedAgentDto {
    pub client_id: String,
    pub name: String,
    /// Where its connection goes, as the consent page showed it.
    pub redirect_host: String,
    /// It may change things, not only read them.
    pub may_write: bool,
    pub connected_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    /// The session it acts in, the `sid` of its tokens.
    pub session_id: Uuid,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedAgentListDto {
    pub agents: Vec<ConnectedAgentDto>,
}
