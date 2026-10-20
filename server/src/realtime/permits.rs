//! Bounds the event streams anyone may open, signed in or not. The user's own
//! stream is bounded by the accounts behind it; these are not, and each one
//! keeps a connection and a receiver alive for as long as it lasts.

use crate::common::rate_limit::client_network;
use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr},
    sync::{Arc, Mutex, PoisonError},
};

/// A whole school reaches the internet through one address, and every pupil
/// on the sign-in or an invite page holds a stream, so this covers a school
/// while still stopping one client from exhausting the instance.
const PER_NETWORK: usize = 200;

/// Far above the visitors one instance serves, so only a flood reaches it.
const TOTAL: usize = 10_000;

/// Requests without a forwarded address share one allowance. Behind the
/// reverse proxy every request carries one.
const UNKNOWN_NETWORK: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);

#[derive(Clone, Default)]
pub struct VisitorPermits {
    held: Arc<Mutex<Held>>,
}

#[derive(Default)]
struct Held {
    total: usize,
    by_network: HashMap<IpAddr, usize>,
}

/// One open stream's share of its network's allowance, given back when the
/// stream ends.
pub struct VisitorPermit {
    held: Arc<Mutex<Held>>,
    network: IpAddr,
}

impl VisitorPermits {
    /// A permit for one more stream from `ip`, unless its network or the
    /// instance already holds as many as they may.
    pub fn acquire(&self, ip: Option<IpAddr>) -> Option<VisitorPermit> {
        let network = ip.map_or(UNKNOWN_NETWORK, client_network);
        let mut held = lock(&self.held);

        let from_network = held.by_network.get(&network).copied().unwrap_or_default();
        if held.total >= TOTAL || from_network >= PER_NETWORK {
            return None;
        }

        held.total += 1;
        held.by_network.insert(network, from_network + 1);

        Some(VisitorPermit {
            held: Arc::clone(&self.held),
            network,
        })
    }
}

impl Drop for VisitorPermit {
    fn drop(&mut self) {
        let mut held = lock(&self.held);
        held.total -= 1;
        // Networks without streams are forgotten, so the map only ever holds
        // the ones connected right now.
        if let Some(count) = held.by_network.get_mut(&self.network) {
            *count -= 1;
            if *count == 0 {
                held.by_network.remove(&self.network);
            }
        }
    }
}

/// The counts stay consistent even if a holder panicked, since every update
/// is a single step.
fn lock(held: &Mutex<Held>) -> std::sync::MutexGuard<'_, Held> {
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
        assert!(lock(&permits.held).by_network.is_empty());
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
}
