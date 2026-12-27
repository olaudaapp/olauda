//! Rate limits for features that call a paid AI model, counted per account and
//! per network, so neither one account nor many throwaway ones can run up API
//! costs. Each feature sets its own budgets; superadmins bypass them.

use super::rate_limit::client_network;
use chrono::TimeDelta;
use governor::{
    Quota, RateLimiter,
    clock::{Clock, DefaultClock},
    state::keyed::DefaultKeyedStateStore,
};
use std::{hash::Hash, net::IpAddr, num::NonZeroU32, sync::Arc, time::Duration};
use uuid::Uuid;

/// How often idle keys whose quota has fully replenished are evicted.
const PRUNE_INTERVAL: Duration = Duration::from_secs(10 * 60);

type KeyedLimiter<K> = RateLimiter<K, DefaultKeyedStateStore<K>, DefaultClock>;

/// `burst` generations at once, and one more every `refill`.
#[derive(Debug, Clone, Copy)]
pub struct Budget {
    pub burst: u32,
    pub refill: Duration,
}

#[derive(Clone)]
pub struct GenerationLimits {
    per_user: Arc<KeyedLimiter<Uuid>>,
    per_network: Arc<KeyedLimiter<IpAddr>>,
}

impl GenerationLimits {
    pub fn new(per_user: Budget, per_network: Budget) -> Self {
        Self {
            per_user: Arc::new(keyed_limiter(per_user)),
            per_network: Arc::new(keyed_limiter(per_network)),
        }
    }

    /// Checks and consumes one generation for a non-superadmin caller. Returns
    /// how long to wait if either the account or network budget is exhausted.
    pub fn check(&self, user_id: Uuid, ip: Option<IpAddr>) -> Result<(), TimeDelta> {
        // Check per-user first so one noisy account cannot drain a shared
        // school NAT's network budget once its own quota is empty.
        check_key(&self.per_user, &user_id)?;
        if let Some(ip) = ip {
            check_key(&self.per_network, &client_network(ip))?;
        }
        Ok(())
    }

    /// Evicts idle entries periodically; holds the limiters weakly so the task
    /// stops with the server.
    pub fn spawn_pruning(&self) {
        let per_user = Arc::downgrade(&self.per_user);
        let per_network = Arc::downgrade(&self.per_network);
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(PRUNE_INTERVAL);
            loop {
                interval.tick().await;
                let (Some(users), Some(networks)) = (per_user.upgrade(), per_network.upgrade())
                else {
                    return;
                };
                users.retain_recent();
                networks.retain_recent();
            }
        });
    }
}

fn keyed_limiter<K: Hash + Eq + Clone>(budget: Budget) -> KeyedLimiter<K> {
    let burst = NonZeroU32::new(budget.burst).expect("burst must be non-zero");
    let quota = Quota::with_period(budget.refill)
        .expect("refill period must be non-zero")
        .allow_burst(burst);
    RateLimiter::keyed(quota)
}

fn check_key<K: Hash + Eq + Clone>(limiter: &KeyedLimiter<K>, key: &K) -> Result<(), TimeDelta> {
    limiter.check_key(key).map_err(|not_until| {
        let wait = not_until.wait_time_from(DefaultClock::default().now());
        TimeDelta::from_std(wait).unwrap_or(TimeDelta::hours(1))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const USER_BURST: u32 = 3;
    const NETWORK_BURST: u32 = 6;

    fn limits() -> GenerationLimits {
        let refill = Duration::from_secs(60 * 60);
        GenerationLimits::new(
            Budget {
                burst: USER_BURST,
                refill,
            },
            Budget {
                burst: NETWORK_BURST,
                refill,
            },
        )
    }

    #[test]
    fn user_is_rate_limited_after_burst() {
        let limits = limits();
        let user = Uuid::from_u128(1);
        let ip: IpAddr = "203.0.113.10".parse().unwrap();

        for _ in 0..USER_BURST {
            assert!(limits.check(user, Some(ip)).is_ok());
        }
        let wait = limits.check(user, Some(ip)).unwrap_err();
        assert!(wait > TimeDelta::zero());
    }

    #[test]
    fn network_cap_stops_multi_account_abuse_from_same_ip() {
        let limits = limits();
        let ip: IpAddr = "203.0.113.20".parse().unwrap();

        for i in 1..=u128::from(NETWORK_BURST) {
            assert!(limits.check(Uuid::from_u128(i), Some(ip)).is_ok());
        }
        // A brand-new account from the same network is still blocked.
        let wait = limits.check(Uuid::from_u128(999), Some(ip)).unwrap_err();
        assert!(wait > TimeDelta::zero());

        // An account from a different network is unaffected.
        let other_ip: IpAddr = "203.0.113.21".parse().unwrap();
        assert!(limits.check(Uuid::from_u128(999), Some(other_ip)).is_ok());
    }
}
