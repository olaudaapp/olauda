//! Ed25519 keys and their JSON Web Key form. Every token between the clients,
//! the authorization server and the API is signed with EdDSA, and each key is
//! named by its RFC 7638 thumbprint, so a `kid` never has to be configured.

use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use ed25519_dalek::pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePrivateKey};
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

const PEM_END: &str = "-----END ";
const PEM_DASHES: &str = "-----";

#[derive(Debug, Error)]
pub enum KeyError {
    #[error("not an Ed25519 key in PKCS#8 PEM form: {0}")]
    Unreadable(String),
    #[error("no key given")]
    Missing,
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

    pub fn public_jwk(&self) -> &Jwk {
        &self.jwk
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

/// The keys a service signs with, newest first. Only the first one signs;
/// the others stay published so tokens they signed verify until they expire.
#[derive(Clone, Debug)]
pub struct SigningKeys {
    keys: Vec<SigningKey>,
}

impl SigningKeys {
    /// Reads one or more concatenated PEM blocks.
    pub fn from_pem_list(pems: &str) -> Result<Self, KeyError> {
        let keys = split_pem_blocks(pems)
            .map(SigningKey::from_pem)
            .collect::<Result<Vec<_>, _>>()?;

        if keys.is_empty() {
            return Err(KeyError::Missing);
        }
        Ok(Self { keys })
    }

    pub fn active(&self) -> &SigningKey {
        // `from_pem_list` refuses an empty list.
        &self.keys[0]
    }

    pub fn jwk_set(&self) -> JwkSet {
        JwkSet {
            keys: self.keys.iter().map(|key| key.jwk.clone()).collect(),
        }
    }

    /// Verifies what these keys signed, for a service that checks its own
    /// tokens.
    pub fn verification_keys(&self) -> VerificationKeys {
        VerificationKeys::from_jwk_set(&self.jwk_set())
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

    /// Reads one or more concatenated `-----BEGIN PUBLIC KEY-----` blocks.
    pub fn from_public_pem_list(pems: &str) -> Result<Self, KeyError> {
        let jwks = split_pem_blocks(pems)
            .map(|pem| {
                ed25519_dalek::VerifyingKey::from_public_key_pem(pem.trim())
                    .map(|key| public_jwk(&key))
                    .map_err(|e| KeyError::Unreadable(e.to_string()))
            })
            .collect::<Result<Vec<_>, _>>()?;

        if jwks.is_empty() {
            return Err(KeyError::Missing);
        }
        Ok(Self::from_jwk_set(&JwkSet { keys: jwks }))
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

/// Environment variables hold several keys as PEM blocks one after another.
fn split_pem_blocks(pems: &str) -> impl Iterator<Item = &str> {
    let mut rest = pems;
    std::iter::from_fn(move || {
        let end = rest.find(PEM_END)?;
        let label = end + PEM_END.len();
        let close = label + rest[label..].find(PEM_DASHES)? + PEM_DASHES.len();
        let (block, tail) = rest.split_at(close);
        rest = tail;
        Some(block.trim())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Generated with `openssl genpkey -algorithm ed25519`.
    pub const PRIVATE_PEM: &str = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIH7WPnZaHtVI9T9NzJ4n7FZ4JaIJd0hsuZkZfc5hafM/
-----END PRIVATE KEY-----";

    pub const OTHER_PRIVATE_PEM: &str = "-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIPNB/+gttRo42pj/B1yTUBKxelbFQBzcl5RlPO6wfUCi
-----END PRIVATE KEY-----";

    #[test]
    fn a_key_is_named_by_its_thumbprint() {
        let key = SigningKey::from_pem(PRIVATE_PEM).unwrap();
        let again = SigningKey::from_pem(PRIVATE_PEM).unwrap();

        assert!(!key.kid().is_empty());
        assert_eq!(key.kid(), again.kid());
    }

    #[test]
    fn several_keys_are_read_newest_first() {
        let keys =
            SigningKeys::from_pem_list(&format!("{PRIVATE_PEM}\n{OTHER_PRIVATE_PEM}\n")).unwrap();

        assert_eq!(keys.jwk_set().keys.len(), 2);
        assert_eq!(
            keys.active().kid(),
            SigningKey::from_pem(PRIVATE_PEM).unwrap().kid()
        );
    }

    #[test]
    fn no_key_is_an_error() {
        assert!(matches!(
            SigningKeys::from_pem_list(""),
            Err(KeyError::Missing)
        ));
        assert!(
            SigningKeys::from_pem_list(
                "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----"
            )
            .is_err()
        );
    }

    #[test]
    fn published_keys_verify_by_kid() {
        let keys = SigningKeys::from_pem_list(PRIVATE_PEM).unwrap();
        let verification = keys.verification_keys();

        assert!(verification.get(keys.active().kid()).is_some());
        assert!(verification.get("unknown").is_none());
    }
}
