//! The event streams clients follow: a signed-in user's own, the public one
//! every visitor may follow, and those of links people outside a group open.
//! `realtime` below them carries the changes, so every module can publish.

pub mod handlers;
mod link_feed;
mod public_feed;
pub mod routes;
mod user_feed;
