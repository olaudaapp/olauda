//! Secrets the API keeps for a while but never reads in the clear except to
//! use them: the web sessions' refresh tokens at rest, and a sign-in in
//! progress in its cookie. AES-256-GCM, so anything tampered with fails to
//! open instead of decrypting to something else.

use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};
use std::sync::Arc;

const NONCE_LEN: usize = 12;

#[derive(Clone)]
pub struct SealingKey(Arc<Aes256Gcm>);

impl SealingKey {
    /// Derives the key from the server's secret, separated by `context`, so
    /// the secret never encrypts anything with the same key twice over for
    /// different purposes.
    pub fn derive(secret: &str, context: &str) -> Self {
        let key = Sha256::new()
            .chain_update(context.as_bytes())
            .chain_update([0])
            .chain_update(secret.as_bytes())
            .finalize();
        Self(Arc::new(
            Aes256Gcm::new_from_slice(&key).expect("SHA-256 yields an AES-256 key"),
        ))
    }

    pub fn seal(&self, plaintext: &[u8]) -> String {
        let mut nonce = [0u8; NONCE_LEN];
        OsRng.fill_bytes(&mut nonce);

        let ciphertext = self
            .0
            .encrypt(&Nonce::from(nonce), plaintext)
            .expect("AES-GCM encrypts any message of this size");

        let mut sealed = nonce.to_vec();
        sealed.extend_from_slice(&ciphertext);
        BASE64_URL_SAFE_NO_PAD.encode(sealed)
    }

    /// `None` for anything this key did not seal.
    pub fn open(&self, sealed: &str) -> Option<Vec<u8>> {
        let bytes = BASE64_URL_SAFE_NO_PAD.decode(sealed).ok()?;
        if bytes.len() < NONCE_LEN {
            return None;
        }
        let (nonce, ciphertext) = bytes.split_at(NONCE_LEN);
        let nonce: [u8; NONCE_LEN] = nonce.try_into().ok()?;
        self.0.decrypt(&Nonce::from(nonce), ciphertext).ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_what_it_sealed() {
        let key = SealingKey::derive("secret", "test");
        let sealed = key.seal(b"refresh-token");
        assert_eq!(key.open(&sealed).unwrap(), b"refresh-token");
    }

    #[test]
    fn another_context_cannot_open_it() {
        let sealed = SealingKey::derive("secret", "one").seal(b"value");
        assert!(SealingKey::derive("secret", "two").open(&sealed).is_none());
    }

    #[test]
    fn a_tampered_value_does_not_open() {
        let key = SealingKey::derive("secret", "test");
        let mut sealed = key.seal(b"value").into_bytes();
        let last = sealed.len() - 1;
        sealed[last] = if sealed[last] == b'A' { b'B' } else { b'A' };
        assert!(key.open(&String::from_utf8(sealed).unwrap()).is_none());
        assert!(key.open("not base64 !").is_none());
    }
}
