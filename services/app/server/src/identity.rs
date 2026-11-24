//! Who is calling, as the authorization server vouches for it.
//!
//! The API verifies access tokens itself, against the authorization server's
//! published keys, and never asks it whether a token is still good. It signs
//! the web app in as its backend (the BFF): tokens stay here, and the browser
//! holds nothing but a session cookie. Native apps send their access token as
//! a bearer token.

pub mod auth_events;
pub mod client;
pub mod dto;
pub mod ended_sessions;
pub mod handlers;
pub mod keys;
pub mod routes;
pub mod service_api;
pub mod users;
pub mod web_session;
