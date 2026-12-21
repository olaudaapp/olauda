//! What is stored about AI assistants: their registrations, what each user
//! granted them, and their sessions, which are refresh token families like
//! those of the apps.

use super::{
    dto::{ConnectedAgentDto, ConnectedAgentListDto},
    registration::{ValidRegistration, display_host},
};
use crate::{
    auth::token::AGENT_DISCONNECTED,
    common::{client::ClientInfo, tokens::AGENT_CLIENT_PREFIX},
    error::AppResult,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::{DateTime, Utc};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// Registrations no user has connected yet, at most about ten kilobytes each.
/// Far above what assistants register in a day, which is how long an
/// unconnected registration is kept.
const MAX_UNCONNECTED_REGISTRATIONS: i64 = 20_000;

#[derive(Debug, Clone)]
pub struct AgentClient {
    pub id: String,
    pub name: String,
    pub redirect_uris: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct RegisteredClient {
    pub id: String,
    pub created_at: DateTime<Utc>,
}

pub struct AgentService {
    state: AppState,
}

impl AgentService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    fn db(&self) -> &PgPool {
        &self.state.db
    }

    /// Stores a registration, or refuses it with `None` while too many others
    /// wait for their first connection.
    pub async fn register(
        &self,
        registration: &ValidRegistration,
    ) -> AppResult<Option<RegisteredClient>> {
        let id = format!("{AGENT_CLIENT_PREFIX}{}", Uuid::new_v4().simple());
        // Registration needs no account, so nothing but this bound keeps
        // registrations from many networks from filling the disk until the
        // daily cleanup removes them. Counting stops at the bound, so a full
        // table costs no more than one that just reached it.
        let created_at = sqlx::query_scalar!(
            r#"INSERT INTO agent_clients (id, name, redirect_uris)
               SELECT $1, $2, $3
               WHERE (SELECT count(*) FROM (
                          SELECT 1 FROM agent_clients c
                          WHERE NOT EXISTS (SELECT 1 FROM agent_grants g WHERE g.client_id = c.id)
                          LIMIT $4
                      ) unconnected) < $4
               RETURNING created_at"#,
            id,
            registration.name,
            &registration.redirect_uris,
            MAX_UNCONNECTED_REGISTRATIONS,
        )
        .fetch_optional(self.db())
        .await?;

        Ok(created_at.map(|created_at| RegisteredClient { id, created_at }))
    }

    pub async fn find_client(&self, client_id: &str) -> AppResult<Option<AgentClient>> {
        Ok(sqlx::query_as!(
            AgentClient,
            r#"SELECT id, name, redirect_uris FROM agent_clients WHERE id = $1"#,
            client_id
        )
        .fetch_optional(self.db())
        .await?)
    }

    pub async fn account_email(&self, user_id: Uuid) -> AppResult<Option<String>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT email FROM accounts WHERE id = $1 AND NOT suspended"#,
            user_id
        )
        .fetch_optional(self.db())
        .await?)
    }

    /// Records what the user agreed the assistant may do, replacing what they
    /// agreed to before.
    pub async fn grant(
        &self,
        user_id: Uuid,
        client: &AgentClient,
        redirect_uri: &str,
        may_write: bool,
        client_info: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db().begin().await?;
        sqlx::query!(
            r#"INSERT INTO agent_grants (user_id, client_id, may_write, redirect_uri)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (user_id, client_id)
               DO UPDATE SET may_write = EXCLUDED.may_write,
                             redirect_uri = EXCLUDED.redirect_uri, granted_at = now()"#,
            user_id,
            client.id,
            may_write,
            redirect_uri,
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::AgentConnected)
            .user(user_id)
            .actor(user_id)
            .client(client_info)
            .metadata(json!({
                "clientId": client.id,
                "name": client.name,
                "mayWrite": may_write,
            }))
            .record(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(())
    }

    /// Whether the assistant may change things for the user; `None` when the
    /// user granted it nothing, or took it back.
    pub async fn granted_write(
        conn: &mut PgConnection,
        user_id: Uuid,
        client_id: &str,
    ) -> AppResult<Option<bool>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT may_write FROM agent_grants WHERE user_id = $1 AND client_id = $2"#,
            user_id,
            client_id
        )
        .fetch_optional(conn)
        .await?)
    }

    /// The assistants with a live session, most recently used first.
    pub async fn list_connected(&self, user_id: Uuid) -> AppResult<ConnectedAgentListDto> {
        let rows = sqlx::query!(
            r#"SELECT c.id, c.name, g.may_write,
                      COALESCE(g.redirect_uri, c.redirect_uris[1]) AS redirect_uri,
                      s.family_id AS "family_id!",
                      s.connected_at AS "connected_at!",
                      s.last_used_at AS "last_used_at!"
               FROM agent_grants g
               JOIN agent_clients c ON c.id = g.client_id
               JOIN LATERAL (
                   SELECT family_id, min(issued_at) AS connected_at,
                          max(last_used_at) AS last_used_at
                   FROM refresh_tokens
                   WHERE user_id = g.user_id AND client_id = g.client_id
                     AND revoked_at IS NULL AND expires_at > now()
                   GROUP BY family_id
                   ORDER BY max(last_used_at) DESC
                   LIMIT 1
               ) s ON true
               WHERE g.user_id = $1
               ORDER BY s.last_used_at DESC"#,
            user_id
        )
        .fetch_all(self.db())
        .await?;

        let agents = rows
            .into_iter()
            .map(|row| ConnectedAgentDto {
                redirect_host: row
                    .redirect_uri
                    .as_deref()
                    .map(display_host)
                    .unwrap_or_default(),
                client_id: row.id,
                name: row.name,
                may_write: row.may_write,
                connected_at: row.connected_at,
                last_used_at: row.last_used_at,
                session_id: row.family_id,
            })
            .collect();

        Ok(ConnectedAgentListDto { agents })
    }

    /// Takes back what the user granted and ends the assistant's session, so
    /// its refresh token is refused from now on. `false` when it was not
    /// connected.
    pub async fn disconnect(
        &self,
        user_id: Uuid,
        client_id: &str,
        client_info: &ClientInfo,
    ) -> AppResult<bool> {
        let mut tx = self.db().begin().await?;
        let name = sqlx::query_scalar!(
            r#"DELETE FROM agent_grants g USING agent_clients c
               WHERE g.user_id = $1 AND g.client_id = $2 AND c.id = g.client_id
               RETURNING c.name"#,
            user_id,
            client_id
        )
        .fetch_optional(&mut *tx)
        .await?;

        let Some(name) = name else {
            return Ok(false);
        };

        sqlx::query!(
            r#"UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = $1
               WHERE user_id = $2 AND client_id = $3 AND revoked_at IS NULL"#,
            AGENT_DISCONNECTED,
            user_id,
            client_id,
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::AgentDisconnected)
            .user(user_id)
            .actor(user_id)
            .client(client_info)
            .metadata(json!({ "clientId": client_id, "name": name }))
            .record(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(true)
    }
}
