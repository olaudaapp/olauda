//! A rate limit that counts each key, such as a user or a network, against a
//! budget of its own.

use governor::{
    Quota, RateLimiter,
    clock::{Clock, DefaultClock, QuantaInstant},
    middleware::NoOpMiddleware,
};
use std::{hash::Hash, num::NonZeroU32, sync::Arc, time::Duration};
use tower_governor::governor::SharedRateLimiter;

type Limiter<K> = SharedRateLimiter<K, NoOpMiddleware<QuantaInstant>>;

/// `burst` at once, and one more every `refill`.
#[derive(Debug, Clone, Copy)]
pub struct Budget {
    pub burst: u32,
    pub refill: Duration,
}

#[derive(Clone)]
pub struct KeyedLimiter<K: Hash + Eq + Clone>(Limiter<K>);

impl<K: Hash + Eq + Clone + Send + Sync + 'static> KeyedLimiter<K> {
    pub fn new(budget: Budget) -> Self {
        let burst = NonZeroU32::new(budget.burst).expect("a limit allows at least one request");
        let quota = Quota::with_period(budget.refill)
            .expect("a limit refills over a non-zero period")
            .allow_burst(burst);
        Self(Arc::new(RateLimiter::keyed(quota)))
    }

    /// Takes one from the key's budget, or tells how long until there is one.
    pub fn check(&self, key: &K) -> Result<(), Duration> {
        self.0
            .check_key(key)
            .map_err(|not_until| not_until.wait_time_from(DefaultClock::default().now()))
    }

    pub fn spawn_pruning(&self, interval: Duration) {
        prune_idle(&self.0, interval);
    }
}

/// Forgets the keys whose quota has fully replenished regularly, or every one
/// ever seen would keep an entry for good. Holds the limiter weakly, so the
/// task ends along with it.
pub fn prune_idle<K: Hash + Eq + Clone + Send + Sync + 'static>(
    limiter: &Limiter<K>,
    interval: Duration,
) {
    let limiter = Arc::downgrade(limiter);
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(interval);
        loop {
            interval.tick().await;
            let Some(limiter) = limiter.upgrade() else {
                break;
            };
            limiter.retain_recent();
        }
    });
}
