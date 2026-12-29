//! Rate limits for drafting tasks and notes from uploaded files (`gemini-helium`).
//!
//! Every draft is a paid generation that nothing caches, so non-superadmins
//! get enough for a busy school day, while scripts cannot burn the
//! API quota. Superadmins bypass these limits.

use crate::common::{generation_limits::GenerationLimits, keyed_limiter::Budget};
use std::time::Duration;

/// Covers every lesson of a long day uploaded in one sitting, plus up to 48
/// drafts per day per account.
const PER_USER: Budget = Budget {
    burst: 10,
    refill: Duration::from_secs(30 * 60),
};

/// Covers a whole class behind one school NAT while capping multi-account
/// abuse from the same IPv4 address or IPv6 /64 prefix.
const PER_NETWORK: Budget = Budget {
    burst: 40,
    refill: Duration::from_secs(10 * 60),
};

pub fn file_draft_limits() -> GenerationLimits {
    GenerationLimits::new(PER_USER, PER_NETWORK)
}
