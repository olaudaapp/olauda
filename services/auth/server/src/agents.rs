//! AI assistants a user connects to their account, such as Claude through
//! its connectors (MCP). They register themselves (RFC 7591), the user agrees
//! on the consent page to what each may do, and their tokens open only the
//! API's MCP endpoint. The API lists and disconnects them for the user.

pub mod dto;
pub mod handlers;
pub mod registration;
pub mod routes;
pub mod service;
