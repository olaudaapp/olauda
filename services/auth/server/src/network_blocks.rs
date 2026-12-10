//! Networks superadmins block from signing in and up, such as one a
//! credential stuffing attack comes from. The API manages them for the
//! superadmins; every route of the auth client refuses requests from them.
//! Sessions that already exist go on: ending them is up to the superadmins.

pub mod blocklist;
pub mod handlers;
pub mod routes;
pub mod service;
