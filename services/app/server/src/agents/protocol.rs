//! The messages of the MCP endpoint: JSON-RPC 2.0 as the Model Context
//! Protocol uses it over Streamable HTTP, without server-initiated streams.
//! One request per POST, answered with one JSON response; a notification is
//! acknowledged with `202` and no body.

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use utoipa::ToSchema;

/// The protocol versions this server speaks, newest first. A client asking
/// for another gets the newest, and decides itself whether it can go on.
pub const PROTOCOL_VERSIONS: [&str; 3] = ["2025-11-25", "2025-06-18", "2025-03-26"];

pub const JSONRPC_VERSION: &str = "2.0";

/// The id a client numbers its requests with.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum RpcId {
    Number(i64),
    Text(String),
}

/// A request, or a notification when it carries no id. The parameters are
/// read once the method says what they are.
#[derive(Debug, Deserialize, ToSchema)]
pub struct RpcRequest {
    pub jsonrpc: String,
    pub id: Option<RpcId>,
    pub method: String,
    #[schema(value_type = Option<Object>)]
    pub params: Option<Box<RawValue>>,
}

#[derive(Serialize, ToSchema)]
pub struct RpcResponse {
    pub jsonrpc: &'static str,
    /// `null` only when the request was too malformed to read its id.
    pub id: Option<RpcId>,
    #[serde(flatten)]
    pub outcome: RpcOutcome,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum RpcOutcome {
    Result(McpResult),
    Error(RpcError),
}

impl RpcResponse {
    pub fn result(id: Option<RpcId>, result: McpResult) -> Self {
        Self {
            jsonrpc: JSONRPC_VERSION,
            id,
            outcome: RpcOutcome::Result(result),
        }
    }

    pub fn error(id: Option<RpcId>, error: RpcError) -> Self {
        Self {
            jsonrpc: JSONRPC_VERSION,
            id,
            outcome: RpcOutcome::Error(error),
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
pub struct RpcError {
    pub code: i32,
    pub message: String,
}

impl RpcError {
    pub fn parse_error() -> Self {
        Self::new(-32700, "The body is not a JSON-RPC message.")
    }

    pub fn invalid_request() -> Self {
        Self::new(-32600, "Send one JSON-RPC 2.0 request per POST.")
    }

    pub fn method_not_found(method: &str) -> Self {
        Self::new(-32601, &format!("Unknown method {method}."))
    }

    pub fn invalid_params(detail: &str) -> Self {
        Self::new(-32602, detail)
    }

    fn new(code: i32, message: &str) -> Self {
        Self {
            code,
            message: message.to_owned(),
        }
    }
}

/// What the methods answer with.
#[derive(Serialize, ToSchema)]
#[serde(untagged)]
pub enum McpResult {
    Initialize(InitializeResult),
    Tools(ToolList),
    ToolCall(ToolCallResult),
    /// `ping`, and whatever else succeeds with nothing to say.
    Empty(EmptyResult),
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EmptyResult {}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitializeParams {
    pub protocol_version: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct InitializeResult {
    pub protocol_version: &'static str,
    pub capabilities: ServerCapabilities,
    pub server_info: ServerInfo,
    /// What the assistant should know before it uses the tools.
    pub instructions: &'static str,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ServerCapabilities {
    pub tools: ToolsCapability,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ToolsCapability {
    /// The tools of a connection change only when the user changes what it
    /// may do, which starts a new connection.
    pub list_changed: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ServerInfo {
    pub name: &'static str,
    pub title: &'static str,
    pub version: &'static str,
}

#[derive(Serialize, ToSchema)]
pub struct ToolList {
    pub tools: Vec<ToolDescription>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ToolDescription {
    pub name: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    /// The JSON Schema of the tool's arguments.
    #[schema(value_type = Object)]
    pub input_schema: utoipa::openapi::RefOr<utoipa::openapi::schema::Schema>,
    pub annotations: ToolAnnotations,
}

/// Hints for the assistant's client, which may ask the user before a change.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ToolAnnotations {
    /// The same as the tool's own title: older clients and the Claude
    /// directory read only this one.
    pub title: &'static str,
    pub read_only_hint: bool,
    pub destructive_hint: bool,
    pub idempotent_hint: bool,
    /// Every tool stays within Olauda.
    pub open_world_hint: bool,
}

#[derive(Debug, Deserialize)]
pub struct ToolCallParams {
    pub name: String,
    pub arguments: Option<Box<RawValue>>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ToolCallResult {
    pub content: Vec<TextContent>,
    /// The tool ran but could not do what was asked; the text says why, for
    /// the assistant to act on.
    pub is_error: bool,
}

impl ToolCallResult {
    pub fn text(text: String) -> Self {
        Self {
            content: vec![TextContent::new(text)],
            is_error: false,
        }
    }

    pub fn failure(text: String) -> Self {
        Self {
            content: vec![TextContent::new(text)],
            is_error: true,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TextContent {
    /// Always `text`.
    pub r#type: &'static str,
    pub text: String,
}

impl TextContent {
    fn new(text: String) -> Self {
        Self {
            r#type: "text",
            text,
        }
    }
}

/// The version to answer an `initialize` with.
pub fn negotiate_version(requested: Option<&str>) -> &'static str {
    PROTOCOL_VERSIONS
        .into_iter()
        .find(|supported| Some(*supported) == requested)
        .unwrap_or(PROTOCOL_VERSIONS[0])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_known_version_is_kept_and_any_other_gets_the_newest() {
        assert_eq!(negotiate_version(Some("2025-06-18")), "2025-06-18");
        assert_eq!(negotiate_version(Some("2024-11-05")), PROTOCOL_VERSIONS[0]);
        assert_eq!(negotiate_version(None), PROTOCOL_VERSIONS[0]);
    }

    #[test]
    fn responses_carry_either_a_result_or_an_error() {
        let ok = RpcResponse::result(Some(RpcId::Number(1)), McpResult::Empty(EmptyResult {}));
        assert_eq!(
            serde_json::to_string(&ok).unwrap(),
            r#"{"jsonrpc":"2.0","id":1,"result":{}}"#
        );

        let failed = RpcResponse::error(
            Some(RpcId::Text("a".to_owned())),
            RpcError::method_not_found("resources/list"),
        );
        assert_eq!(
            serde_json::to_string(&failed).unwrap(),
            r#"{"jsonrpc":"2.0","id":"a","error":{"code":-32601,"message":"Unknown method resources/list."}}"#
        );
    }

    #[test]
    fn a_notification_has_no_id() {
        let note: RpcRequest =
            serde_json::from_str(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#)
                .unwrap();
        assert!(note.id.is_none());
        assert!(note.params.is_none());
    }
}
