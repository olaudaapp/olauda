//! The OpenID Connect provider: authorization code flow with PKCE, refresh
//! token rotation, client credentials for the API, and RP-initiated logout.

pub mod browser_session;
pub mod client_auth;
pub mod clients;
pub mod dto;
pub mod error;
pub mod handlers;
pub mod pkce;
pub mod reply;
pub mod routes;
pub mod service;
