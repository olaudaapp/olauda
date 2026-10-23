// Request plumbing the API shares with the authorization server.
pub use shared::{client, locale, theme};

pub mod app_version;
pub mod cloudinary;
pub mod created;
pub mod email;
pub mod encryption;
pub mod extractors;
pub mod gotenberg;
pub mod group_type;
pub mod hetzner;
pub mod meminfo;
pub mod memory_hard;
pub mod metric;
pub mod name_generator;
pub mod names;
pub mod open_holidays;
pub mod origin_check;
pub mod pagination;
pub mod patch;
pub mod path_params;
pub mod permission;
pub mod rate_limit;
pub mod role;
pub mod school_week;
pub mod sealed;
pub mod text;
pub mod wakeup;
