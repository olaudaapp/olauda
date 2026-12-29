//! Strict rate limits for AI timetable image imports (`gemini-helium`).
//!
//! Because `gemini-helium` is a paid generation model, non-superadmins are
//! heavily capped both per account and per network so random users or
//! throwaway accounts cannot run up API costs. Superadmins bypass these limits.

use crate::common::{generation_limits::GenerationLimits, keyed_limiter::Budget};
use std::time::Duration;

/// A normal user sets up a group's timetable once and may retry once or twice
/// if a photo was blurry; beyond that, 1 refill every 8 hours caps daily use
/// to 3 calls per account.
const PER_USER: Budget = Budget {
    burst: 3,
    refill: Duration::from_secs(8 * 60 * 60),
};

/// Caps throwaway accounts created from the same IPv4 address or IPv6 /64
/// prefix, while still letting a few classes behind a school NAT set up on the
/// same day.
const PER_NETWORK: Budget = Budget {
    burst: 6,
    refill: Duration::from_secs(2 * 60 * 60),
};

pub fn schedule_import_limits() -> GenerationLimits {
    GenerationLimits::new(PER_USER, PER_NETWORK)
}
