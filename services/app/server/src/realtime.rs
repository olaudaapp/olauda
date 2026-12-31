//! Live updates. A change is published through Postgres `NOTIFY`, so it
//! reaches every server instance and only once its transaction commits; each
//! instance fans it out to the `event_streams` it concerns.

pub mod event;
pub mod feed;
pub mod hub;
pub mod permits;
