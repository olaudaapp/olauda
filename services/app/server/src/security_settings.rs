//! How the account signs in, as the app's settings show it: password,
//! two-factor authentication, passkeys, Google and Apple, sessions,
//! confirming who the user is, and deleting the account. The authorization server owns all of
//! it; these routes pass each request on for the signed-in user and session,
//! and keep the API's side (web sessions, live updates) in step.

pub mod dto;
pub mod handlers;
pub mod routes;
