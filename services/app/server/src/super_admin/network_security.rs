//! Failed sign-ins and blocked networks. Both are the authorization server's,
//! which enforces the blocks; the API passes them on for the superadmins and
//! logs who blocked what.

use super::dto::{AnomalyRange, BlockNetworkDto};
use crate::{
    common::client::ClientInfo,
    error::{AppError, AppResult},
    identity::{
        client::AuthServerClient,
        service_api::{NetworkBlockDto, NewNetworkBlockDto, SecurityAnomaliesDto},
    },
    realtime::event::{AdminTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::Utc;
use ipnetwork::IpNetwork;
use reqwest::Method;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

pub struct NetworkSecurityService {
    db: PgPool,
    auth_server: AuthServerClient,
}

impl NetworkSecurityService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            auth_server: s.auth_server.clone(),
        }
    }

    pub async fn anomalies(&self, range: AnomalyRange) -> AppResult<SecurityAnomaliesDto> {
        self.auth_server
            .call::<(), _>(
                Method::GET,
                &format!("/security/anomalies?hours={}", range.hours()),
                None,
                None,
            )
            .await
    }

    pub async fn blocks(&self) -> AppResult<Vec<NetworkBlockDto>> {
        self.auth_server
            .call::<(), _>(Method::GET, "/network-blocks", None, None)
            .await
    }

    /// The authorization server checks the network itself; only whether it
    /// holds the superadmin's own address is known here alone.
    pub async fn block(
        &self,
        dto: &BlockNetworkDto,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<NetworkBlockDto> {
        if blocks_own_address(&dto.network, client) {
            return Err(AppError::OwnNetwork);
        }

        let block: NetworkBlockDto = self
            .auth_server
            .call(
                Method::POST,
                "/network-blocks",
                None,
                Some(&NewNetworkBlockDto {
                    network: dto.network.clone(),
                    expires_at: dto.duration.length().map(|length| Utc::now() + length),
                    created_by: admin_id,
                }),
            )
            .await?;

        self.record(
            SecurityEventKind::AdminNetworkBlocked,
            json!({
                "network": block.network,
                "expiresAt": block.expires_at,
            }),
            admin_id,
            client,
        )
        .await?;
        Ok(block)
    }

    pub async fn unblock(&self, id: Uuid, admin_id: Uuid, client: &ClientInfo) -> AppResult<()> {
        self.auth_server
            .execute::<()>(Method::DELETE, &format!("/network-blocks/{id}"), None, None)
            .await?;

        self.record(
            SecurityEventKind::AdminNetworkUnblocked,
            json!({ "blockId": id }),
            admin_id,
            client,
        )
        .await
    }

    /// The change already happened at the authorization server, so the log
    /// entry follows it rather than sharing its transaction.
    async fn record(
        &self,
        kind: SecurityEventKind,
        metadata: serde_json::Value,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        SecurityEvent::new(kind)
            .actor(admin_id)
            .client(client)
            .metadata(metadata)
            .record(&mut *tx)
            .await?;
        publish(&mut *tx, [Notice::admin(AdminTopic::NetworkBlocks)]).await?;
        tx.commit().await?;
        Ok(())
    }
}

/// Whether the network holds the address the request came from. A network
/// that does not parse is left for the authorization server to refuse.
fn blocks_own_address(network: &str, client: &ClientInfo) -> bool {
    let Ok(network) = network.trim().parse::<IpNetwork>() else {
        return false;
    };
    client
        .ip
        .is_some_and(|ip| network.contains(ip.to_canonical()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn from(ip: &str) -> ClientInfo {
        ClientInfo {
            ip: Some(ip.parse().unwrap()),
            ..ClientInfo::default()
        }
    }

    #[test]
    fn refuses_a_network_holding_the_own_address() {
        assert!(blocks_own_address("203.0.113.0/24", &from("203.0.113.7")));
        assert!(blocks_own_address("203.0.113.7", &from("203.0.113.7")));
        assert!(blocks_own_address(
            "203.0.113.0/24",
            &from("::ffff:203.0.113.7")
        ));
    }

    #[test]
    fn allows_other_networks() {
        assert!(!blocks_own_address("198.51.100.0/24", &from("203.0.113.7")));
        assert!(!blocks_own_address("2001:db8::/32", &from("203.0.113.7")));
    }

    #[test]
    fn leaves_what_does_not_parse_to_the_authorization_server() {
        assert!(!blocks_own_address("example.com", &from("203.0.113.7")));
        assert!(!blocks_own_address(
            "203.0.113.0/24",
            &ClientInfo::default()
        ));
    }
}
