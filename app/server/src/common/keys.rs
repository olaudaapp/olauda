//! Ed25519 keys and their JSON Web Key form: the key the API signs its client
//! assertions with, and the authorization server's published keys it
//! verifies tokens against. Each key is named by its RFC 7638 thumbprint, so
//! a `kid` never has to be configured.

use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use ed25519_dalek::pkcs8::{DecodePrivateKey, EncodePrivateKey};
use jsonwebtoken::{
    Algorithm, DecodingKey, EncodingKey, Header,
    jwk::{
        AlgorithmParameters, CommonParameters, EllipticCurve, Jwk, JwkSet, KeyAlgorithm,
        OctetKeyPairParameters, OctetKeyPairType, PublicKeyUse, ThumbprintHash,
    },
};
use serde::Serialize;
use std::collections::HashMap;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum KeyError {
    #[error("not an Ed25519 key in PKCS#8 PEM form: {0}")]
    Unreadable(String),
    #[error("token could not be signed: {0}")]
    Signing(#[from] jsonwebtoken::errors::Error),
}

/// A private key and the public JWK that verifies its signatures.
#[derive(Clone)]
pub struct SigningKey {
    encoding: EncodingKey,
    jwk: Jwk,
}

impl std::fmt::Debug for SigningKey {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SigningKey")
            .field("kid", &self.kid())
            .finish_non_exhaustive()
    }
}

impl SigningKey {
    /// Reads a `-----BEGIN PRIVATE KEY-----` block, as
    /// `openssl genpkey -algorithm ed25519` writes it.
    pub fn from_pem(pem: &str) -> Result<Self, KeyError> {
        let key = ed25519_dalek::SigningKey::from_pkcs8_pem(pem.trim())
            .map_err(|e| KeyError::Unreadable(e.to_string()))?;
        let der = key
            .to_pkcs8_der()
            .map_err(|e| KeyError::Unreadable(e.to_string()))?;

        Ok(Self {
            encoding: EncodingKey::from_ed_der(der.as_bytes()),
            jwk: public_jwk(&key.verifying_key()),
        })
    }

    pub fn kid(&self) -> &str {
        self.jwk.common.key_id.as_deref().unwrap_or_default()
    }

    /// Signs `claims` with this key, naming it in the header so the verifier
    /// can pick the right one while keys rotate.
    pub fn sign<C: Serialize>(&self, typ: &str, claims: &C) -> Result<String, KeyError> {
        let mut header = Header::new(Algorithm::EdDSA);
        header.typ = Some(typ.to_owned());
        header.kid = Some(self.kid().to_owned());

        Ok(jsonwebtoken::encode(&header, claims, &self.encoding)?)
    }
}

/// Public keys by `kid`.
#[derive(Clone, Default)]
pub struct VerificationKeys {
    by_kid: HashMap<String, DecodingKey>,
}

impl std::fmt::Debug for VerificationKeys {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_set().entries(self.by_kid.keys()).finish()
    }
}

impl VerificationKeys {
    /// Keeps only the Ed25519 signing keys; anything else in the set could
    /// never verify a token this system issues.
    pub fn from_jwk_set(set: &JwkSet) -> Self {
        let by_kid = set
            .keys
            .iter()
            .filter(|jwk| is_ed25519(jwk))
            .filter_map(|jwk| {
                let kid = jwk.common.key_id.clone()?;
                let key = DecodingKey::from_jwk(jwk).ok()?;
                Some((kid, key))
            })
            .collect();

        Self { by_kid }
    }

    pub fn get(&self, kid: &str) -> Option<&DecodingKey> {
        self.by_kid.get(kid)
    }

    pub fn is_empty(&self) -> bool {
        self.by_kid.is_empty()
    }
}

fn is_ed25519(jwk: &Jwk) -> bool {
    matches!(
        &jwk.algorithm,
        AlgorithmParameters::OctetKeyPair(params) if params.curve == EllipticCurve::Ed25519
    ) && jwk.common.public_key_use != Some(PublicKeyUse::Encryption)
}

/// jsonwebtoken cannot derive the JWK of an Ed25519 key itself.
fn public_jwk(key: &ed25519_dalek::VerifyingKey) -> Jwk {
    let mut jwk = Jwk {
        common: CommonParameters {
            public_key_use: Some(PublicKeyUse::Signature),
            key_algorithm: Some(KeyAlgorithm::EdDSA),
            ..Default::default()
        },
        algorithm: AlgorithmParameters::OctetKeyPair(OctetKeyPairParameters {
            key_type: OctetKeyPairType::OctetKeyPair,
            curve: EllipticCurve::Ed25519,
            x: BASE64_URL_SAFE_NO_PAD.encode(key.as_bytes()),
        }),
    };
    jwk.common.key_id = Some(jwk.thumbprint(ThumbprintHash::SHA256));
    jwk
}

/// The keys that verify what this key signs, as a JWKS publishes them.
#[cfg(test)]
impl SigningKey {
    pub fn verification_keys(&self) -> VerificationKeys {
        VerificationKeys::from_jwk_set(&JwkSet {
            keys: vec![self.jwk.clone()],
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Generated with `openssl genpkey -algorithm ed25519`.
    const PRIVATE_PEM: &str = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIH7WPnZaHtVI9T9NzJ4n7FZ4JaIJd0hsuZkZfc5hafM/
-----END PRIVATE KEY-----";

    #[test]
    fn a_key_is_named_by_its_thumbprint() {
        let key = SigningKey::from_pem(PRIVATE_PEM).unwrap();
        let again = SigningKey::from_pem(PRIVATE_PEM).unwrap();

        assert!(!key.kid().is_empty());
        assert_eq!(key.kid(), again.kid());
    }

    #[test]
    fn published_keys_verify_by_kid() {
        let key = SigningKey::from_pem(PRIVATE_PEM).unwrap();
        let verification = key.verification_keys();

        assert!(verification.get(key.kid()).is_some());
        assert!(verification.get("unknown").is_none());
    }

    #[test]
    fn a_malformed_key_is_an_error() {
        assert!(
            SigningKey::from_pem("-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----")
                .is_err()
        );
    }
}
