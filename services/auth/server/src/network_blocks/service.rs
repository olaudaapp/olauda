use super::blocklist::NetworkBlocklist;
use crate::{
    error::{AppError, AppResult},
    internal::dto::{NetworkBlockDto, NewNetworkBlockDto},
    state::AppState,
};
use chrono::Utc;
use ipnetwork::IpNetwork;
use sqlx::PgPool;
use uuid::Uuid;

/// The widest networks a block may cover. A school's whole provider, or a
/// typo such as `0.0.0.0/0`, must not lock everyone out.
const MIN_IPV4_PREFIX: u8 = 16;
const MIN_IPV6_PREFIX: u8 = 32;

pub struct NetworkBlockService {
    db: PgPool,
    blocklist: NetworkBlocklist,
}

impl NetworkBlockService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            blocklist: state.network_blocks.clone(),
        }
    }

    /// The blocks that hold now, newest first.
    pub async fn list(&self) -> AppResult<Vec<NetworkBlockDto>> {
        let blocks = sqlx::query_as!(
            NetworkBlockDto,
            r#"SELECT b.id, b.network::text AS "network!", b.created_at, b.expires_at,
                      a.email AS "created_by_email?"
               FROM network_blocks b
               LEFT JOIN accounts a ON a.id = b.created_by
               WHERE b.expires_at IS NULL OR b.expires_at > now()
               ORDER BY b.created_at DESC"#
        )
        .fetch_all(&self.db)
        .await?;
        Ok(blocks)
    }

    /// Blocks the network, or renews an existing block of it with the new
    /// end. Blocks that ended are deleted on the way.
    pub async fn block(&self, dto: &NewNetworkBlockDto) -> AppResult<NetworkBlockDto> {
        let network = parse_network(&dto.network)?;
        if dto.expires_at.is_some_and(|end| end <= Utc::now()) {
            return Err(AppError::bad_request("A block has to end in the future."));
        }

        let mut tx = self.db.begin().await?;
        sqlx::query!(r#"DELETE FROM network_blocks WHERE expires_at <= now()"#)
            .execute(&mut *tx)
            .await?;
        let block = sqlx::query_as!(
            NetworkBlockDto,
            r#"WITH saved AS (
                   INSERT INTO network_blocks (network, expires_at, created_by)
                   VALUES ($1, $2, $3)
                   ON CONFLICT (network) DO UPDATE
                   SET expires_at = EXCLUDED.expires_at, created_at = now(),
                       created_by = EXCLUDED.created_by
                   RETURNING id, network, created_at, expires_at, created_by
               )
               SELECT s.id, s.network::text AS "network!", s.created_at, s.expires_at,
                      a.email AS "created_by_email?"
               FROM saved s LEFT JOIN accounts a ON a.id = s.created_by"#,
            network,
            dto.expires_at,
            dto.created_by
        )
        .fetch_one(&mut *tx)
        .await?;
        tx.commit().await?;

        self.blocklist.reload(&self.db).await?;
        Ok(block)
    }

    /// Lifts the block and returns what it was, so it can be logged.
    pub async fn unblock(&self, id: Uuid) -> AppResult<NetworkBlockDto> {
        let removed = sqlx::query_as!(
            NetworkBlockDto,
            r#"WITH removed AS (
                   DELETE FROM network_blocks WHERE id = $1
                   RETURNING id, network, created_at, expires_at, created_by
               )
               SELECT r.id AS "id!", r.network::text AS "network!",
                      r.created_at AS "created_at!", r.expires_at,
                      a.email AS "created_by_email?"
               FROM removed r LEFT JOIN accounts a ON a.id = r.created_by"#,
            id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("No such block."))?;

        self.blocklist.reload(&self.db).await?;
        Ok(removed)
    }
}

/// An address or a network in CIDR notation, as the network it names: a bare
/// address is a network of one, and host bits are cleared, so
/// `203.0.113.7/24` blocks `203.0.113.0/24`.
fn parse_network(raw: &str) -> AppResult<IpNetwork> {
    let invalid = || AppError::bad_request("Not an address or a network.");
    let parsed: IpNetwork = raw.trim().parse().map_err(|_| invalid())?;
    let (address, prefix) = match parsed {
        IpNetwork::V4(v4) => (std::net::IpAddr::V4(v4.network()), v4.prefix()),
        IpNetwork::V6(v6) => (std::net::IpAddr::V6(v6.network()), v6.prefix()),
    };
    let min_prefix = if address.is_ipv4() {
        MIN_IPV4_PREFIX
    } else {
        MIN_IPV6_PREFIX
    };
    if prefix < min_prefix {
        return Err(AppError::bad_request("The network is too wide to block."));
    }
    IpNetwork::new(address, prefix).map_err(|_| invalid())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn network(raw: &str) -> String {
        parse_network(raw).unwrap().to_string()
    }

    #[test]
    fn a_bare_address_is_a_network_of_one() {
        assert_eq!(network("203.0.113.7"), "203.0.113.7/32");
        assert_eq!(network("2001:db8::1"), "2001:db8::1/128");
    }

    #[test]
    fn host_bits_are_cleared() {
        assert_eq!(network("203.0.113.7/24"), "203.0.113.0/24");
        assert_eq!(network(" 2001:db8:1:2:3::9/64 "), "2001:db8:1:2::/64");
    }

    #[test]
    fn refuses_networks_wider_than_the_limit() {
        assert!(parse_network("0.0.0.0/0").is_err());
        assert!(parse_network("10.0.0.0/15").is_err());
        assert!(parse_network("10.0.0.0/16").is_ok());
        assert!(parse_network("2001:db8::/31").is_err());
        assert!(parse_network("2001:db8::/32").is_ok());
    }

    #[test]
    fn refuses_what_is_no_address() {
        assert!(parse_network("example.com").is_err());
        assert!(parse_network("203.0.113.0/33").is_err());
        assert!(parse_network("").is_err());
    }
}
