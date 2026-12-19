//! The authorization server's public keys, fetched from its JWKS and kept.

use crate::{
    common::keys::VerificationKeys,
    common::tokens::{
        self, ACCESS_TOKEN_TYPE, AccessClaims, AgentAccessClaims, Expected, TokenError,
    },
};
use serde::de::DeserializeOwned;
use std::{
    sync::{Arc, PoisonError, RwLock},
    time::{Duration, Instant},
};
use tokio::sync::Mutex;

/// A token signed with a key the API does not know yet makes it refetch the
/// keys, but no more often than this, so forged `kid`s cannot make it hammer
/// the authorization server.
const REFETCH_INTERVAL: Duration = Duration::from_secs(30);

/// Where AI assistants reach the API; their tokens name it as audience.
pub const MCP_PATH: &str = "/mcp";

#[derive(Clone)]
pub struct AuthServerKeys {
    jwks_url: String,
    issuer: String,
    audience: String,
    /// The MCP endpoint, the audience of AI assistants' tokens.
    agent_audience: String,
    http: reqwest::Client,
    keys: Arc<RwLock<VerificationKeys>>,
    last_fetch: Arc<Mutex<Option<Instant>>>,
}

impl AuthServerKeys {
    pub fn new(http: reqwest::Client, internal_url: &str, issuer: &str, audience: &str) -> Self {
        Self {
            jwks_url: format!("{internal_url}/.well-known/jwks.json"),
            issuer: issuer.to_owned(),
            audience: audience.to_owned(),
            agent_audience: format!("{audience}{MCP_PATH}"),
            http,
            keys: Arc::default(),
            last_fetch: Arc::default(),
        }
    }

    /// The claims of an access token for this API, if it holds up.
    pub async fn verify_access(&self, token: &str) -> Option<AccessClaims> {
        self.verify(token, ACCESS_TOKEN_TYPE).await
    }

    /// The claims of an AI assistant's access token for the MCP endpoint, if
    /// it holds up.
    pub async fn verify_agent_access(&self, token: &str) -> Option<AgentAccessClaims> {
        self.verify_for(token, ACCESS_TOKEN_TYPE, &self.agent_audience)
            .await
    }

    /// The claims of a token of type `typ` the authorization server signed
    /// for this API, if it holds up.
    pub async fn verify<C: DeserializeOwned>(&self, token: &str, typ: &str) -> Option<C> {
        self.verify_for(token, typ, &self.audience).await
    }

    /// A key this API does not know yet makes it fetch the keys once more.
    async fn verify_for<C: DeserializeOwned>(
        &self,
        token: &str,
        typ: &str,
        audience: &str,
    ) -> Option<C> {
        match self.verify_with_current(token, typ, audience) {
            Err(TokenError::UnknownKey(_)) if self.refetch().await => {
                self.verify_with_current(token, typ, audience).ok()
            }
            result => result.ok(),
        }
    }

    fn verify_with_current<C: DeserializeOwned>(
        &self,
        token: &str,
        typ: &str,
        audience: &str,
    ) -> Result<C, TokenError> {
        let keys = self.keys.read().unwrap_or_else(PoisonError::into_inner);
        tokens::verify(
            token,
            &keys,
            Expected {
                issuer: &self.issuer,
                audience,
                typ,
            },
        )
    }

    /// The keys for checking the ID tokens the web app's sign-ins return.
    pub async fn current(&self) -> VerificationKeys {
        if self
            .keys
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .is_empty()
        {
            self.refetch().await;
        }
        self.keys
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    /// Fetches the keys unless that happened just now. `true` when new keys
    /// arrived.
    pub async fn refetch(&self) -> bool {
        let mut last_fetch = self.last_fetch.lock().await;
        if last_fetch.is_some_and(|at| at.elapsed() < REFETCH_INTERVAL) {
            return false;
        }
        *last_fetch = Some(Instant::now());

        match self.fetch().await {
            Ok(keys) => {
                *self.keys.write().unwrap_or_else(PoisonError::into_inner) = keys;
                true
            }
            Err(e) => {
                tracing::warn!("Signing keys of the authorization server not fetched: {e:#}");
                false
            }
        }
    }

    async fn fetch(&self) -> anyhow::Result<VerificationKeys> {
        let set: jsonwebtoken::jwk::JwkSet = self
            .http
            .get(&self.jwks_url)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;

        let keys = VerificationKeys::from_jwk_set(&set);
        anyhow::ensure!(!keys.is_empty(), "the key set holds no Ed25519 signing key");
        Ok(keys)
    }
}
