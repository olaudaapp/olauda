//! AI assistants acting for a user through the Model Context Protocol, such
//! as Claude with Olauda added as a connector. The user connects one at the
//! authorization server, agreeing to reading only or to changes too; its
//! tokens name the MCP endpoint as their audience, so no other route accepts
//! them, and it acts as the member the user is in each group.
//!
//! Limits on top of the user's own permissions: a fixed set of tools (no
//! deletion, nothing about the account, no superadmin reach), the write
//! tools only with the user's consent, and a pace per assistant for calls
//! and for changes.

pub mod caller;
pub mod handlers;
pub mod limits;
pub mod protocol;
pub mod routes;
pub mod subject_names;
pub mod tools;
