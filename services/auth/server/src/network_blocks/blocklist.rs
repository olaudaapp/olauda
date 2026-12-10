//! The blocked networks, held in memory so checking a request costs no query.
//! The list is reloaded after every change made through this server and every
//! minute, so a change made elsewhere and a block that ends take effect
//! within a minute.

use crate::{common::client::ClientInfo, error::AppError, state::AppState};
use axum::{
    extract::{Request, State},
    http::Method,
    middleware::Next,
    response::Response,
};
use chrono::{DateTime, Utc};
use ipnetwork::IpNetwork;
use sqlx::PgPool;
use std::{
    net::IpAddr,
    sync::{Arc, PoisonError, RwLock},
    time::Duration,
};

const REFRESH_INTERVAL: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Copy)]
struct Block {
    network: IpNetwork,
    expires_at: Option<DateTime<Utc>>,
}

impl Block {
    fn applies_to(&self, ip: IpAddr, now: DateTime<Utc>) -> bool {
        self.expires_at.is_none_or(|end| end > now) && self.network.contains(ip)
    }
}

#[derive(Clone, Default)]
pub struct NetworkBlocklist {
    blocks: Arc<RwLock<Arc<[Block]>>>,
}

impl NetworkBlocklist {
    /// Whether a block holds for `ip`. An IPv4 address an IPv6 socket wrapped
    /// counts as the IPv4 address it is.
    pub fn blocks(&self, ip: IpAddr) -> bool {
        let ip = ip.to_canonical();
        let now = Utc::now();
        // Only a panic while swapping the list poisons the lock, and the list
        // it leaves is still whole.
        let blocks = Arc::clone(&self.blocks.read().unwrap_or_else(PoisonError::into_inner));
        blocks.iter().any(|block| block.applies_to(ip, now))
    }

    pub async fn reload(&self, db: &PgPool) -> sqlx::Result<()> {
        let rows = sqlx::query!(
            r#"SELECT network, expires_at FROM network_blocks
               WHERE expires_at IS NULL OR expires_at > now()"#
        )
        .fetch_all(db)
        .await?;

        let blocks: Arc<[Block]> = rows
            .into_iter()
            .map(|row| Block {
                network: row.network,
                expires_at: row.expires_at,
            })
            .collect();
        *self.blocks.write().unwrap_or_else(PoisonError::into_inner) = blocks;
        Ok(())
    }

    /// Keeps the list current for as long as the server runs. A reload that
    /// fails keeps the list it had and tries again a minute later.
    pub fn spawn_refresh(&self, db: PgPool) {
        let blocklist = self.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(REFRESH_INTERVAL);
            loop {
                interval.tick().await;
                if let Err(err) = blocklist.reload(&db).await {
                    tracing::warn!("Network blocks not reloaded: {err}");
                }
            }
        });
    }

    #[cfg(test)]
    fn with(blocks: &[(&str, Option<DateTime<Utc>>)]) -> Self {
        let blocks: Arc<[Block]> = blocks
            .iter()
            .map(|(network, expires_at)| Block {
                network: network.parse().unwrap(),
                expires_at: *expires_at,
            })
            .collect();
        Self {
            blocks: Arc::new(RwLock::new(blocks)),
        }
    }
}

/// Route layer for the auth client: nobody signs in or up from a blocked
/// network. Reads pass, so the pages still load and can say why: every step
/// that signs in or changes an account writes, except the Google callback,
/// which checks for itself.
pub async fn reject_blocked_networks(
    State(state): State<AppState>,
    client: ClientInfo,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    let reads = matches!(
        *request.method(),
        Method::GET | Method::HEAD | Method::OPTIONS
    );
    if !reads && client.ip.is_some_and(|ip| state.network_blocks.blocks(ip)) {
        return Err(AppError::NetworkBlocked);
    }
    Ok(next.run(request).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeDelta;

    fn ip(raw: &str) -> IpAddr {
        raw.parse().unwrap()
    }

    #[test]
    fn blocks_every_address_of_a_network() {
        let list = NetworkBlocklist::with(&[("203.0.113.0/24", None)]);
        assert!(list.blocks(ip("203.0.113.7")));
        assert!(list.blocks(ip("203.0.113.255")));
        assert!(!list.blocks(ip("203.0.114.1")));
    }

    #[test]
    fn blocks_a_single_address() {
        let list = NetworkBlocklist::with(&[("198.51.100.4/32", None)]);
        assert!(list.blocks(ip("198.51.100.4")));
        assert!(!list.blocks(ip("198.51.100.5")));
    }

    #[test]
    fn blocks_an_ipv6_network() {
        let list = NetworkBlocklist::with(&[("2001:db8:1:2::/64", None)]);
        assert!(list.blocks(ip("2001:db8:1:2:aaaa::1")));
        assert!(!list.blocks(ip("2001:db8:1:3::1")));
    }

    #[test]
    fn counts_a_wrapped_ipv4_address_as_ipv4() {
        let list = NetworkBlocklist::with(&[("203.0.113.0/24", None)]);
        assert!(list.blocks(ip("::ffff:203.0.113.7")));
    }

    #[test]
    fn an_ended_block_no_longer_applies() {
        let ended = Utc::now() - TimeDelta::minutes(1);
        let running = Utc::now() + TimeDelta::minutes(1);
        let list = NetworkBlocklist::with(&[
            ("203.0.113.0/24", Some(ended)),
            ("198.51.100.0/24", Some(running)),
        ]);
        assert!(!list.blocks(ip("203.0.113.7")));
        assert!(list.blocks(ip("198.51.100.7")));
    }

    #[test]
    fn an_empty_list_blocks_nobody() {
        assert!(!NetworkBlocklist::default().blocks(ip("203.0.113.7")));
    }
}
