//! Rate limits for features that call a paid AI model, counted per account and
//! per network, so neither one account nor many throwaway ones can run up API
//! costs. Each feature sets its own budgets; superadmins bypass them.

use super::{
    keyed_limiter::{Budget, KeyedLimiter},
    rate_limit::client_network,
};
use chrono::TimeDelta;
use std::{net::IpAddr, time::Duration};
use uuid::Uuid;

/// How often idle keys whose quota has fully replenished are evicted.
const PRUNE_INTERVAL: Duration = Duration::from_secs(10 * 60);

#[derive(Clone)]
pub struct GenerationLimits {
    per_user: KeyedLimiter<Uuid>,
    per_network: KeyedLimiter<IpAddr>,
}

impl GenerationLimits {
    pub fn new(per_user: Budget, per_network: Budget) -> Self {
        Self {
            per_user: KeyedLimiter::new(per_user),
            per_network: KeyedLimiter::new(per_network),
        }
    }

    /// Checks and consumes one generation for a non-superadmin caller. Returns
    /// how long to wait if either the account or network budget is exhausted.
    pub fn check(&self, user_id: Uuid, ip: Option<IpAddr>) -> Result<(), TimeDelta> {
        // Check per-user first so one noisy account cannot drain a shared
        // school NAT's network budget once its own quota is empty.
        let checked = self.per_user.check(&user_id).and_then(|()| match ip {
            Some(ip) => self.per_network.check(&client_network(ip)),
            None => Ok(()),
        });
        checked.map_err(|wait| TimeDelta::from_std(wait).unwrap_or(TimeDelta::hours(1)))
    }

    pub fn spawn_pruning(&self) {
        self.per_user.spawn_pruning(PRUNE_INTERVAL);
        self.per_network.spawn_pruning(PRUNE_INTERVAL);
    }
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
