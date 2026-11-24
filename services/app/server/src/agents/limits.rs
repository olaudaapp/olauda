//! How fast an AI assistant may act for a user. Assistants run on their
//! makers' servers, which many users share, so the limits count per user and
//! assistant rather than per network like the API's other limits.

use governor::{
    Quota, RateLimiter,
    clock::{Clock, DefaultClock},
    state::keyed::DefaultKeyedStateStore,
};
use std::{
    num::NonZeroU32,
    sync::{Arc, Weak},
    time::Duration,
};
use uuid::Uuid;

/// Requests of any kind: a conversation that reads a lot still fits, a loop
/// gone wrong is slowed to one request a second.
const CALL_BURST: u32 = 60;
const CALL_REFILL: Duration = Duration::from_secs(1);

/// Changes: what a user would make in a busy hour by hand. An assistant
/// asked to fill a group with tasks stops after this many and is told when
/// it may go on.
const CHANGE_BURST: u32 = 30;
const CHANGE_REFILL: Duration = Duration::from_secs(2 * 60);

/// How often keys whose quota has fully replenished are forgotten.
const PRUNE_INTERVAL: Duration = Duration::from_secs(60);

/// The user and the assistant acting for them.
pub type AgentKey = (Uuid, String);

type Limiter = RateLimiter<AgentKey, DefaultKeyedStateStore<AgentKey>, DefaultClock>;

#[derive(Clone)]
pub struct AgentLimits {
    calls: Arc<Limiter>,
    changes: Arc<Limiter>,
}

/// How long until the assistant may try again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RetryAfter(pub Duration);

impl Default for AgentLimits {
    fn default() -> Self {
        Self {
            calls: Arc::new(limiter(CALL_BURST, CALL_REFILL)),
            changes: Arc::new(limiter(CHANGE_BURST, CHANGE_REFILL)),
        }
    }
}

impl AgentLimits {
    pub fn check_call(&self, key: &AgentKey) -> Result<(), RetryAfter> {
        check(&self.calls, key)
    }

    pub fn check_change(&self, key: &AgentKey) -> Result<(), RetryAfter> {
        check(&self.changes, key)
    }

    /// Forgets idle assistants regularly, so the limiters hold only recent
    /// ones. Holds them weakly, so the task ends with the server.
    pub fn spawn_pruning(&self) {
        let limiters: [Weak<Limiter>; 2] =
            [Arc::downgrade(&self.calls), Arc::downgrade(&self.changes)];
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(PRUNE_INTERVAL);
            loop {
                interval.tick().await;
                for limiter in &limiters {
                    let Some(limiter) = limiter.upgrade() else {
                        return;
                    };
                    limiter.retain_recent();
                }
            }
        });
    }
}

fn limiter(burst: u32, refill: Duration) -> Limiter {
    let burst = NonZeroU32::new(burst).expect("a limit allows at least one request");
    let quota = Quota::with_period(refill)
        .expect("a limit refills over a non-zero period")
        .allow_burst(burst);
    RateLimiter::keyed(quota)
}

fn check(limiter: &Limiter, key: &AgentKey) -> Result<(), RetryAfter> {
    limiter
        .check_key(key)
        .map_err(|not_until| RetryAfter(not_until.wait_time_from(DefaultClock::default().now())))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(n: u128) -> AgentKey {
        (Uuid::from_u128(n), "agent-1".to_owned())
    }

    #[test]
    fn changes_stop_after_the_burst_and_say_when_to_retry() {
        let limits = AgentLimits::default();
        for _ in 0..CHANGE_BURST {
            assert!(limits.check_change(&key(1)).is_ok());
        }
        let RetryAfter(wait) = limits.check_change(&key(1)).unwrap_err();
        assert!(wait > Duration::ZERO && wait <= CHANGE_REFILL);
    }

    #[test]
    fn each_user_has_their_own_budget() {
        let limits = AgentLimits::default();
        for _ in 0..CHANGE_BURST {
            limits.check_change(&key(1)).unwrap();
        }
        assert!(limits.check_change(&key(2)).is_ok());
        assert!(limits.check_call(&key(1)).is_ok());
    }
}
