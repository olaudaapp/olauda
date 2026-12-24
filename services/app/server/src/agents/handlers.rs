use super::{
    caller::{AgentCaller, mcp_resource},
    protocol::{
        EmptyResult, InitializeParams, InitializeResult, JSONRPC_VERSION, McpResult, RpcError,
        RpcRequest, RpcResponse, ServerCapabilities, ServerInfo, ToolAnnotations, ToolCallParams,
        ToolCallResult, ToolDescription, ToolList, ToolsCapability, negotiate_version,
    },
    tools::{self, INSTRUCTIONS, Tool},
};
use crate::{
    common::tokens::{AGENT_READ_SCOPE, AGENT_WRITE_SCOPE},
    state::AppState,
};
use axum::{
    Json,
    body::Bytes,
    extract::State,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Serialize, de::DeserializeOwned};
use utoipa::ToSchema;

/// OAuth 2.0 Protected Resource Metadata (RFC 9728): where an assistant gets
/// a token for the MCP endpoint.
#[derive(Debug, Serialize, ToSchema)]
pub struct ProtectedResourceDto {
    pub resource: String,
    pub authorization_servers: Vec<String>,
    pub scopes_supported: Vec<&'static str>,
    pub bearer_methods_supported: Vec<&'static str>,
    pub resource_name: &'static str,
}

#[utoipa::path(
    get,
    path = "/.well-known/oauth-protected-resource/mcp",
    tag = "agents",
    responses((status = 200, body = ProtectedResourceDto)),
)]
pub async fn get_protected_resource(State(state): State<AppState>) -> Json<ProtectedResourceDto> {
    Json(protected_resource(&state))
}

/// The same metadata where clients look that do not insert the resource's
/// path into the well-known address.
#[utoipa::path(
    get,
    path = "/.well-known/oauth-protected-resource",
    tag = "agents",
    responses((status = 200, body = ProtectedResourceDto)),
)]
pub async fn get_protected_resource_root(
    State(state): State<AppState>,
) -> Json<ProtectedResourceDto> {
    Json(protected_resource(&state))
}

fn protected_resource(state: &AppState) -> ProtectedResourceDto {
    ProtectedResourceDto {
        resource: mcp_resource(state),
        authorization_servers: vec![state.config.auth.issuer.clone()],
        scopes_supported: vec![AGENT_READ_SCOPE, AGENT_WRITE_SCOPE],
        bearer_methods_supported: vec!["header"],
        resource_name: "Olauda",
    }
}

/// The MCP endpoint (Streamable HTTP). One JSON-RPC message per request; the
/// server keeps no session and starts no stream of its own.
#[utoipa::path(
    post,
    path = "/mcp",
    tag = "agents",
    request_body = RpcRequest,
    responses(
        (status = 200, body = RpcResponse),
        (status = 202, description = "A notification, acknowledged"),
    ),
)]
pub async fn handle_mcp(
    State(state): State<AppState>,
    caller: AgentCaller,
    body: Bytes,
) -> Response {
    // Read by hand, so a malformed message still gets a JSON-RPC answer.
    let Ok(request) = serde_json::from_slice::<RpcRequest>(&body) else {
        let error = if serde_json::from_slice::<serde::de::IgnoredAny>(&body).is_ok() {
            RpcError::invalid_request()
        } else {
            RpcError::parse_error()
        };
        return Json(RpcResponse::error(None, error)).into_response();
    };
    if request.jsonrpc != JSONRPC_VERSION {
        return Json(RpcResponse::error(request.id, RpcError::invalid_request())).into_response();
    }
    let Some(id) = request.id else {
        // Notifications (`initialized`, `cancelled`) need no answer.
        return StatusCode::ACCEPTED.into_response();
    };

    let outcome = answer(&state, &caller, &request.method, request.params.as_deref()).await;
    let response = match outcome {
        Ok(result) => RpcResponse::result(Some(id), result),
        Err(error) => RpcResponse::error(Some(id), error),
    };
    Json(response).into_response()
}

async fn answer(
    state: &AppState,
    caller: &AgentCaller,
    method: &str,
    params: Option<&serde_json::value::RawValue>,
) -> Result<McpResult, RpcError> {
    match method {
        "initialize" => {
            let params: InitializeParams = read_params(params)?;
            Ok(McpResult::Initialize(InitializeResult {
                protocol_version: negotiate_version(params.protocol_version.as_deref()),
                capabilities: ServerCapabilities {
                    tools: ToolsCapability {
                        list_changed: false,
                    },
                },
                server_info: ServerInfo {
                    name: "olauda",
                    title: "Olauda",
                    version: env!("CARGO_PKG_VERSION"),
                },
                instructions: INSTRUCTIONS,
            }))
        }
        "ping" => Ok(McpResult::Empty(EmptyResult {})),
        "tools/list" => Ok(McpResult::Tools(ToolList {
            tools: Tool::available_to(caller).map(describe).collect(),
        })),
        "tools/call" => {
            let params: ToolCallParams = read_params(params)?;
            // A changing tool of a connection for reading only is no
            // unknown tool: the call says how the user can allow it.
            let tool = Tool::from_name(&params.name).ok_or_else(|| {
                RpcError::invalid_params(&format!("Unknown tool {}.", params.name))
            })?;
            let result = match tools::call(state, caller, tool, params.arguments.as_deref()).await {
                Ok(text) => ToolCallResult::text(text),
                Err(failure) => ToolCallResult::failure(failure.explain()),
            };
            Ok(McpResult::ToolCall(result))
        }
        other => Err(RpcError::method_not_found(other)),
    }
}

fn read_params<T: DeserializeOwned>(
    params: Option<&serde_json::value::RawValue>,
) -> Result<T, RpcError> {
    serde_json::from_str(params.map_or("{}", |raw| raw.get()))
        .map_err(|e| RpcError::invalid_params(&e.to_string()))
}

fn describe(tool: Tool) -> ToolDescription {
    ToolDescription {
        name: tool.name(),
        title: tool.title(),
        description: tool.description(),
        input_schema: tool.input_schema(),
        annotations: ToolAnnotations {
            title: tool.title(),
            read_only_hint: !tool.changes(),
            destructive_hint: tool.destructive(),
            idempotent_hint: tool.idempotent(),
            open_world_hint: false,
        },
    }
}

/// The server opens no stream of its own and keeps no session to end.
#[utoipa::path(
    get,
    path = "/mcp",
    tag = "agents",
    responses((status = 405, description = "Only POST is served")),
)]
pub async fn refuse_mcp_stream() -> Response {
    (StatusCode::METHOD_NOT_ALLOWED, [(header::ALLOW, "POST")]).into_response()
}
