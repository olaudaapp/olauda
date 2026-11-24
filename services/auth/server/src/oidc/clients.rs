//! The clients this server issues tokens to. The two first-party clients are
//! fixed in code; AI assistants register themselves (`crate::agents`) and are
//! looked up in the database.

use crate::{
    agents::service::AgentService,
    common::tokens::{ACCOUNTS_SCOPE, AGENT_CLIENT_PREFIX, API_CLIENT_ID, NATIVE_CLIENT_ID},
    config::Config,
    error::AppResult,
    state::AppState,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClientKind {
    /// Holds a key and authenticates with `private_key_jwt`.
    Confidential,
    /// Holds no secret; PKCE alone binds its codes to it.
    Public,
    /// An AI assistant: a public client that registered itself, whose user
    /// agrees to what it may do on every authorization, and whose tokens are
    /// for the API's MCP endpoint only.
    Agent,
}

#[derive(Debug, Clone)]
pub struct Client {
    pub id: String,
    pub kind: ClientKind,
    /// Where codes may be sent, compared exactly (RFC 9700 section 2.1).
    pub redirect_uris: Vec<String>,
    /// Where `/logout` may send the browser afterwards.
    pub post_logout_redirect_uri: Option<String>,
    /// Whether it may get a service token for itself.
    pub service_scopes: &'static [&'static str],
}

#[derive(Debug, Clone)]
pub struct Clients {
    api: Client,
    native: Client,
}

impl Client {
    pub fn accepts_redirect_uri(&self, redirect_uri: &str) -> bool {
        self.redirect_uris.iter().any(|known| known == redirect_uri)
    }

    /// Clients without a secret name themselves at the token endpoint.
    pub fn is_public(&self) -> bool {
        matches!(self.kind, ClientKind::Public | ClientKind::Agent)
    }

    pub fn is_agent(&self) -> bool {
        self.kind == ClientKind::Agent
    }
}

impl Clients {
    pub fn from_config(config: &Config) -> Self {
        Self {
            api: Client {
                id: API_CLIENT_ID.to_owned(),
                kind: ClientKind::Confidential,
                redirect_uris: vec![config.api_redirect_uri()],
                post_logout_redirect_uri: Some(format!("{}/", config.app_origin)),
                service_scopes: &[ACCOUNTS_SCOPE],
            },
            native: Client {
                id: NATIVE_CLIENT_ID.to_owned(),
                kind: ClientKind::Public,
                redirect_uris: config.native_redirect_uris(),
                post_logout_redirect_uri: None,
                service_scopes: &[],
            },
        }
    }

    /// A first-party client.
    pub fn find(&self, client_id: &str) -> Option<&Client> {
        [&self.api, &self.native]
            .into_iter()
            .find(|client| client.id == client_id)
    }

    /// Any client, the registered assistants included.
    pub async fn resolve(&self, state: &AppState, client_id: &str) -> AppResult<Option<Client>> {
        if let Some(client) = self.find(client_id) {
            return Ok(Some(client.clone()));
        }
        if !client_id.starts_with(AGENT_CLIENT_PREFIX) {
            return Ok(None);
        }
        let agent = AgentService::from_state(state)
            .find_client(client_id)
            .await?;
        Ok(agent.map(|agent| Client {
            id: agent.id,
            kind: ClientKind::Agent,
            redirect_uris: agent.redirect_uris,
            post_logout_redirect_uri: None,
            service_scopes: &[],
        }))
    }
}

/// The scopes an authorization of a first-party client may ask for. `openid`
/// is required: both want to know who signed in.
pub const OPENID_SCOPE: &str = "openid";
pub const AUTHORIZATION_SCOPES: &[&str] = &[OPENID_SCOPE, "email", "offline_access"];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_two_first_party_clients_are_fixed() {
        let clients = Clients::from_config(&Config::for_tests());

        assert_eq!(
            clients.find(API_CLIENT_ID).unwrap().kind,
            ClientKind::Confidential
        );
        assert_eq!(
            clients.find(NATIVE_CLIENT_ID).unwrap().kind,
            ClientKind::Public
        );
        assert!(clients.find("someone-else").is_none());
        assert!(clients.find("agent-0123").is_none());
    }

    #[test]
    fn redirect_uris_match_exactly() {
        let clients = Clients::from_config(&Config::for_tests());
        let native = clients.find(NATIVE_CLIENT_ID).unwrap();
        let app_origin = &Config::for_tests().app_origin;

        assert!(native.accepts_redirect_uri(&format!("{app_origin}/app/callback")));
        assert!(native.accepts_redirect_uri(&format!("{app_origin}/app/debug/callback")));
        assert!(!native.accepts_redirect_uri(&format!("{app_origin}/app/callback/")));
        assert!(!native.accepts_redirect_uri(&format!("{app_origin}/app/callback?x=1")));
        assert!(!native.accepts_redirect_uri("https://attacker.example/app/callback"));
    }

    #[test]
    fn only_the_api_may_call_the_service_api() {
        let clients = Clients::from_config(&Config::for_tests());

        assert!(
            clients
                .find(API_CLIENT_ID)
                .unwrap()
                .service_scopes
                .contains(&ACCOUNTS_SCOPE)
        );
        assert!(
            clients
                .find(NATIVE_CLIENT_ID)
                .unwrap()
                .service_scopes
                .is_empty()
        );
    }
}
