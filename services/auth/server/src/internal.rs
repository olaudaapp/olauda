//! The parts of the service API that concern the API alone: what it copies
//! from accounts, the bans and deletions superadmins make, the figures of the
//! superadmin overview and the credentials of a user's data export.

pub mod anomalies;
pub mod database;
pub mod dto;
pub mod event_log;
pub mod handlers;
pub mod routes;
pub mod service;
