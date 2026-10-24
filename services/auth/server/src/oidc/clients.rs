//! The clients this server issues tokens to. There are exactly two, both
//! first-party, so they are fixed in code rather than registered at runtime.

use crate::{
    common::tokens::{ACCOUNTS_SCOPE, API_CLIENT_ID, NATIVE_CLIENT_ID},
    config::Config,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClientKind {
    /// Holds a key and authenticates with `private_key_jwt`.
    Confidential,
    /// Holds no secret; PKCE alone binds its codes to it.
    Public,
}

#[derive(Debug, Clone)]
pub struct Client {
    pub id: &'static str,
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
}

impl Clients {
    pub fn from_config(config: &Config) -> Self {
        Self {
            api: Client {
                id: API_CLIENT_ID,
                kind: ClientKind::Confidential,
                redirect_uris: vec![config.api_redirect_uri()],
                post_logout_redirect_uri: Some(format!("{}/", config.app_origin)),
                service_scopes: &[ACCOUNTS_SCOPE],
            },
            native: Client {
                id: NATIVE_CLIENT_ID,
                kind: ClientKind::Public,
                redirect_uris: config.native_redirect_uris(),
                post_logout_redirect_uri: None,
                service_scopes: &[],
            },
        }
    }

    pub fn find(&self, client_id: &str) -> Option<&Client> {
        [&self.api, &self.native]
            .into_iter()
            .find(|client| client.id == client_id)
    }
}

/// The scopes an authorization may ask for. `openid` is required: every
/// client here wants to know who signed in.
pub const OPENID_SCOPE: &str = "openid";
pub const AUTHORIZATION_SCOPES: &[&str] = &[OPENID_SCOPE, "email", "offline_access"];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_two_first_party_clients_exist() {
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
