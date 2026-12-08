//! Lenient rate limits for AI assignment solution generation (`gemini-4-hydrogen`).
//!
//! Solutions are shared across a group, so classmates mostly read from the
//! database cache without hitting Gemini. These limits only apply on cache
//! misses for non-superadmins: generous enough that normal students never
//! notice them, while stopping scripts from burning paid API quota.

use crate::common::rate_limit::client_network;
use governor::{
    Quota, RateLimiter,
    clock::{Clock, DefaultClock},
    state::keyed::DefaultKeyedStateStore,
};
use std::{
    net::IpAddr,
    num::NonZeroU32,
    sync::{Arc, Weak},
    time::Duration,
};
use uuid::Uuid;

/// Covers a full evening of new homework in one sitting, plus up to 48
/// uncached generations per day per account.
const USER_BURST: u32 = 15;
const USER_REFILL: Duration = Duration::from_secs(30 * 60);

/// Covers a whole class behind one school NAT while capping multi-account
/// abuse from the same IPv4 address or IPv6 /64 prefix.
const NETWORK_BURST: u32 = 40;
const NETWORK_REFILL: Duration = Duration::from_secs(10 * 60);

/// How often idle keys whose quota has fully replenished are evicted.
const PRUNE_INTERVAL: Duration = Duration::from_secs(10 * 60);

type UserLimiter = RateLimiter<Uuid, DefaultKeyedStateStore<Uuid>, DefaultClock>;
type NetworkLimiter = RateLimiter<IpAddr, DefaultKeyedStateStore<IpAddr>, DefaultClock>;

#[derive(Clone)]
pub struct SolutionLimits {
    per_user: Arc<UserLimiter>,
    per_network: Arc<NetworkLimiter>,
}

impl Default for SolutionLimits {
    fn default() -> Self {
        Self {
            per_user: Arc::new(keyed_limiter(USER_BURST, USER_REFILL)),
            per_network: Arc::new(keyed_limiter(NETWORK_BURST, NETWORK_REFILL)),
        }
    }
}

impl SolutionLimits {
    /// Checks and consumes one generation allowance for a non-superadmin caller.
    pub fn check(&self, user_id: Uuid, ip: Option<IpAddr>) -> Result<(), chrono::TimeDelta> {
        check_key(&self.per_user, &user_id)?;
        if let Some(ip) = ip {
            let network = client_network(ip);
            check_key(&self.per_network, &network)?;
        }
        Ok(())
    }

    /// Evicts idle entries periodically; holds the limiters weakly so the task
    /// stops with the server.
    pub fn spawn_pruning(&self) {
        let per_user: Weak<UserLimiter> = Arc::downgrade(&self.per_user);
        let per_network: Weak<NetworkLimiter> = Arc::downgrade(&self.per_network);
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(PRUNE_INTERVAL);
            loop {
                interval.tick().await;
                let Some(users) = per_user.upgrade() else {
                    return;
                };
                let Some(networks) = per_network.upgrade() else {
                    return;
                };
                users.retain_recent();
                networks.retain_recent();
            }
        });
    }
}

fn keyed_limiter<K: std::hash::Hash + Eq + Clone>(
    burst: u32,
    refill: Duration,
) -> RateLimiter<K, DefaultKeyedStateStore<K>, DefaultClock> {
    let burst = NonZeroU32::new(burst).expect("burst must be non-zero");
    let quota = Quota::with_period(refill)
        .expect("refill period must be non-zero")
        .allow_burst(burst);
    RateLimiter::keyed(quota)
}

fn check_key<K: std::hash::Hash + Eq + Clone>(
    limiter: &RateLimiter<K, DefaultKeyedStateStore<K>, DefaultClock>,
    key: &K,
) -> Result<(), chrono::TimeDelta> {
    limiter.check_key(key).map_err(|not_until| {
        let wait = not_until.wait_time_from(DefaultClock::default().now());
        chrono::TimeDelta::from_std(wait).unwrap_or(chrono::TimeDelta::minutes(10))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn user_is_rate_limited_after_burst() {
        let limits = SolutionLimits::default();
        let user = Uuid::from_u128(1);
        let ip: IpAddr = "203.0.113.10".parse().unwrap();

        for _ in 0..USER_BURST {
            assert!(limits.check(user, Some(ip)).is_ok());
        }
        let wait = limits.check(user, Some(ip)).unwrap_err();
        assert!(wait > chrono::TimeDelta::zero());
    }

    #[test]
    fn network_cap_stops_multi_account_abuse_from_same_ip() {
        let limits = SolutionLimits::default();
        let ip: IpAddr = "203.0.113.20".parse().unwrap();

        for i in 1..=(NETWORK_BURST as u128) {
            assert!(limits.check(Uuid::from_u128(i), Some(ip)).is_ok());
        }
        let wait = limits.check(Uuid::from_u128(999), Some(ip)).unwrap_err();
        assert!(wait > chrono::TimeDelta::zero());

        let other_ip: IpAddr = "203.0.113.21".parse().unwrap();
        assert!(limits.check(Uuid::from_u128(999), Some(other_ip)).is_ok());
    }
}
