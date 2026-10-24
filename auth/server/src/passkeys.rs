pub mod dto;
pub mod handlers;
pub mod routes;
pub mod service;

use crate::config::{PASSKEY_CEREMONY_TTL, WebauthnConfig};
use anyhow::anyhow;
use webauthn_rs::{Webauthn, WebauthnBuilder};

/// Shown by the browser and the passkey manager next to the account name.
const RP_NAME: &str = "Olauda";

/// The ceremony may run on any of the configured origins (the auth client and
/// the app's settings), each of which has to lie within the RP ID's domain.
pub fn relying_party(config: &WebauthnConfig) -> anyhow::Result<Webauthn> {
    let (first, others) = config
        .rp_origins
        .split_first()
        .ok_or_else(|| anyhow!("no WebAuthn origin configured"))?;

    for origin in &config.rp_origins {
        let host = origin.host_str().unwrap_or_default();
        let within = host == config.rp_id || host.ends_with(&format!(".{}", config.rp_id));
        if !within {
            return Err(anyhow!(
                "origin {origin} lies outside the rp_id {}",
                config.rp_id
            ));
        }
    }

    let builder = WebauthnBuilder::new(&config.rp_id, first)
        .map_err(|e| anyhow!("rp_id {} does not match origin {first}: {e}", config.rp_id))?;

    others
        .iter()
        .fold(builder, |builder, origin| {
            builder.append_allowed_origin(origin)
        })
        .rp_name(RP_NAME)
        .timeout(PASSKEY_CEREMONY_TTL)
        .build()
        .map_err(|e| anyhow!("invalid WebAuthn configuration: {e}"))
}
