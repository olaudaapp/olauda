//! Bounds the event streams that may be open at once. Each one keeps a
//! connection and a receiver alive for as long as it lasts, so neither a
//! visitor nor a signed-in user may hold more than their share.

use crate::common::rate_limit::client_network;
use std::{
    collections::HashMap,
    hash::Hash,
    net::{IpAddr, Ipv4Addr},
    sync::{Arc, Mutex, MutexGuard, PoisonError},
};
use uuid::Uuid;

/// A whole school reaches the internet through one address, and every pupil
/// on the sign-in or an invite page holds a stream, so this covers a school
/// while still stopping one client from exhausting the instance.
const PER_NETWORK: usize = 200;

/// Far above the visitors one instance serves, so only a flood reaches it.
const VISITORS_TOTAL: usize = 10_000;

/// Every tab and device of a user holds one stream, and a reconnect briefly
/// holds two; no person gets near this, a script looping on `/events` does.
const PER_USER: usize = 20;

/// The users' streams are bounded by the accounts behind them; this only
/// stops a flood of accounts.
const USERS_TOTAL: usize = 50_000;

/// Requests without a forwarded address share one allowance. Behind the
/// reverse proxy every request carries one.
const UNKNOWN_NETWORK: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);

/// Streams that need no session, counted by the network they come from.
#[derive(Clone)]
pub struct VisitorPermits(Allowance<IpAddr>);

/// The signed-in users' own streams, counted by user.
#[derive(Clone)]
pub struct UserPermits(Allowance<Uuid>);

pub type VisitorPermit = Permit<IpAddr>;
pub type UserPermit = Permit<Uuid>;

impl Default for VisitorPermits {
    fn default() -> Self {
        Self(Allowance::new(PER_NETWORK, VISITORS_TOTAL))
    }
}

impl VisitorPermits {
    /// A permit for one more stream from `ip`, unless its network or the
    /// instance already holds as many as they may.
    pub fn acquire(&self, ip: Option<IpAddr>) -> Option<VisitorPermit> {
        self.0.acquire(ip.map_or(UNKNOWN_NETWORK, client_network))
    }
}

impl Default for UserPermits {
    fn default() -> Self {
        Self(Allowance::new(PER_USER, USERS_TOTAL))
    }
}

impl UserPermits {
    /// A permit for one more stream of `user_id`, unless they or the instance
    /// already hold as many as they may.
    pub fn acquire(&self, user_id: Uuid) -> Option<UserPermit> {
        self.0.acquire(user_id)
    }
}

/// How many streams each holder may keep open, and all of them together.
#[derive(Clone)]
struct Allowance<K> {
    held: Arc<Mutex<Held<K>>>,
    per_holder: usize,
    total: usize,
}

struct Held<K> {
    total: usize,
    by_holder: HashMap<K, usize>,
}

/// One open stream's share of its holder's allowance, given back when the
/// stream ends.
pub struct Permit<K: Hash + Eq> {
    held: Arc<Mutex<Held<K>>>,
    holder: K,
}

impl<K: Hash + Eq + Copy> Allowance<K> {
    fn new(per_holder: usize, total: usize) -> Self {
        Self {
            held: Arc::new(Mutex::new(Held {
                total: 0,
                by_holder: HashMap::new(),
            })),
            per_holder,
            total,
        }
    }

    fn acquire(&self, holder: K) -> Option<Permit<K>> {
        let mut held = lock(&self.held);

        let from_holder = held.by_holder.get(&holder).copied().unwrap_or_default();
        if held.total >= self.total || from_holder >= self.per_holder {
            return None;
        }

        held.total += 1;
        held.by_holder.insert(holder, from_holder + 1);

        Some(Permit {
            held: Arc::clone(&self.held),
            holder,
        })
    }
}

impl<K: Hash + Eq> Drop for Permit<K> {
    fn drop(&mut self) {
        let mut held = lock(&self.held);
        held.total -= 1;
        // Holders without streams are forgotten, so the map only ever holds
        // the ones connected right now.
        if let Some(count) = held.by_holder.get_mut(&self.holder) {
            *count -= 1;
            if *count == 0 {
                held.by_holder.remove(&self.holder);
            }
        }
    }
}

/// The counts stay consistent even if a holder panicked, since every update
/// is a single step.
fn lock<K>(held: &Mutex<Held<K>>) -> MutexGuard<'_, Held<K>> {
    held.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(raw: &str) -> Option<IpAddr> {
        Some(raw.parse().unwrap())
    }

    #[test]
    fn a_network_holds_at_most_its_allowance() {
        let permits = VisitorPermits::default();
        let held: Vec<_> = (0..PER_NETWORK)
            .map(|_| permits.acquire(ip("203.0.113.7")).unwrap())
            .collect();

        assert!(permits.acquire(ip("203.0.113.7")).is_none());
        assert!(permits.acquire(ip("203.0.113.8")).is_some());
        drop(held);
    }

    #[test]
    fn an_ended_stream_frees_its_slot() {
        let permits = VisitorPermits::default();
        let held: Vec<_> = (0..PER_NETWORK)
            .map(|_| permits.acquire(ip("2001:db8::1")).unwrap())
            .collect();
        drop(held);

        assert!(permits.acquire(ip("2001:db8::1")).is_some());
        assert!(lock(&permits.0.held).by_holder.is_empty());
    }

    #[test]
    fn addresses_of_one_ipv6_network_share_its_allowance() {
        let permits = VisitorPermits::default();
        let held: Vec<_> = (0..PER_NETWORK)
            .map(|_| permits.acquire(ip("2001:db8:1:2::1")).unwrap())
            .collect();

        assert!(permits.acquire(ip("2001:db8:1:2:ffff::9")).is_none());
        drop(held);
    }

    #[test]
    fn requests_without_an_address_share_one_allowance() {
        let permits = VisitorPermits::default();
        let held: Vec<_> = (0..PER_NETWORK)
            .map(|_| permits.acquire(None).unwrap())
            .collect();

        assert!(permits.acquire(None).is_none());
        drop(held);
    }

    #[test]
    fn a_user_holds_at_most_their_allowance() {
        let permits = UserPermits::default();
        let user = Uuid::new_v4();
        let held: Vec<_> = (0..PER_USER)
            .map(|_| permits.acquire(user).unwrap())
            .collect();

        assert!(permits.acquire(user).is_none());
        assert!(permits.acquire(Uuid::new_v4()).is_some());

        drop(held);
        assert!(permits.acquire(user).is_some());
    }

    #[test]
    fn the_instance_holds_at_most_its_total() {
        let permits = Allowance::new(2, 3);
        let held: Vec<_> = [1, 1, 2]
            .into_iter()
            .map(|holder| permits.acquire(holder).unwrap())
            .collect();

        assert!(permits.acquire(3).is_none());
        drop(held);
        assert!(permits.acquire(3).is_some());
    }
}
