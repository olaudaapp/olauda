//! How fast an AI assistant may act for a user. Assistants run on their
//! makers' servers, which many users share, so the limits count per user and
//! assistant rather than per network like the API's other limits.

use crate::common::keyed_limiter::{Budget, KeyedLimiter};
use std::time::Duration;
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

#[derive(Clone)]
pub struct AgentLimits {
    calls: KeyedLimiter<AgentKey>,
    changes: KeyedLimiter<AgentKey>,
}

/// How long until the assistant may try again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RetryAfter(pub Duration);

impl Default for AgentLimits {
    fn default() -> Self {
        Self {
            calls: KeyedLimiter::new(Budget {
                burst: CALL_BURST,
                refill: CALL_REFILL,
            }),
            changes: KeyedLimiter::new(Budget {
                burst: CHANGE_BURST,
                refill: CHANGE_REFILL,
            }),
        }
    }
}

impl AgentLimits {
    pub fn check_call(&self, key: &AgentKey) -> Result<(), RetryAfter> {
        self.calls.check(key).map_err(RetryAfter)
    }

    pub fn check_change(&self, key: &AgentKey) -> Result<(), RetryAfter> {
        self.changes.check(key).map_err(RetryAfter)
    }

    pub fn spawn_pruning(&self) {
        self.calls.spawn_pruning(PRUNE_INTERVAL);
        self.changes.spawn_pruning(PRUNE_INTERVAL);
    }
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
