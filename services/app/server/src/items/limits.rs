//! Lenient rate limits for AI assignment solution generation (`gemini-helium`).
//!
//! Solutions are shared across a group, so classmates mostly read from the
//! database cache without hitting Gemini. These limits only apply on cache
//! misses for non-superadmins: generous enough that normal students never
//! notice them, while stopping scripts from burning paid API quota.

use crate::common::{generation_limits::GenerationLimits, keyed_limiter::Budget};
use std::time::Duration;

/// Covers a full evening of new homework in one sitting, plus up to 48
/// uncached generations per day per account.
const PER_USER: Budget = Budget {
    burst: 15,
    refill: Duration::from_secs(30 * 60),
};

/// Covers a whole class behind one school NAT while capping multi-account
/// abuse from the same IPv4 address or IPv6 /64 prefix.
const PER_NETWORK: Budget = Budget {
    burst: 40,
    refill: Duration::from_secs(10 * 60),
};

pub fn solution_limits() -> GenerationLimits {
    GenerationLimits::new(PER_USER, PER_NETWORK)
}
