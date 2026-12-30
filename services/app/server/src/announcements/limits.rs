//! Rate limits for finding the schedule changes an announcement tells of
//! (`gemini-helium`), asked for only once the classifier takes it for one.
//!
//! Beyond them an announcement is published without a suggestion. Superadmins
//! bypass these limits.

use crate::common::{generation_limits::GenerationLimits, keyed_limiter::Budget};
use std::time::Duration;

/// Covers a moderator who passes on a whole substitution plan.
const PER_USER: Budget = Budget {
    burst: 15,
    refill: Duration::from_secs(10 * 60),
};

/// Covers the classes behind one school NAT on a day with many changes while
/// capping multi-account abuse from the same IPv4 address or IPv6 /64 prefix.
const PER_NETWORK: Budget = Budget {
    burst: 60,
    refill: Duration::from_secs(2 * 60),
};

pub fn schedule_suggestion_limits() -> GenerationLimits {
    GenerationLimits::new(PER_USER, PER_NETWORK)
}
