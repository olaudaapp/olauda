//! Push notifications for the native apps: a new announcement and a change to
//! a lesson reach the members they concern, unless they turned them off in
//! their account settings.
//!
//! Every notification is encrypted for the one device it goes to
//! (`encryption`, RFC 8291), so Apple's and Google's push services, which
//! carry it, learn nothing but that the device got something. The device's
//! private key never leaves it: the iOS app's notification service extension
//! and the Android app's messaging service decrypt and show it.
//!
//! The change a notification is about records it with the devices it goes to
//! in its own transaction (`notification`); `delivery` sends it afterwards.

mod apns;
pub mod delivery;
pub mod devices;
pub mod dto;
mod encryption;
mod fcm;
pub mod handlers;
mod messages;
pub mod notification;
pub mod routes;
