//! Live updates. A change is published through Postgres `NOTIFY`, so it
//! reaches every server instance and only once its transaction commits; each
//! instance fans it out to the event streams it concerns: a signed-in user's
//! own, the public one every visitor may follow, and those of links people
//! outside a group open.

pub mod event;
mod feed;

pub use feed::{STREAM_CONTENT_TYPE, ndjson_response};
pub mod handlers;
pub mod hub;
mod link_feed;
mod permits;
mod public_feed;
pub mod routes;
mod user_feed;
