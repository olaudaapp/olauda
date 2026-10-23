//! Proof Key for Code Exchange (RFC 7636). Only `S256` is offered: `plain`
//! would hand the verifier to whoever reads the authorization request.

use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

pub const S256: &str = "S256";

const VERIFIER_MIN_LEN: usize = 43;
const VERIFIER_MAX_LEN: usize = 128;

/// A challenge as RFC 7636 section 4.2 derives it: 32 bytes of SHA-256,
/// base64url without padding.
pub fn is_valid_challenge(challenge: &str) -> bool {
    challenge.len() == 43
        && BASE64_URL_SAFE_NO_PAD
            .decode(challenge)
            .is_ok_and(|bytes| bytes.len() == 32)
}

pub fn verifies(verifier: &str, challenge: &str) -> bool {
    let well_formed = (VERIFIER_MIN_LEN..=VERIFIER_MAX_LEN).contains(&verifier.len())
        && verifier
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~'));
    if !well_formed {
        return false;
    }

    let derived = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    derived.as_bytes().ct_eq(challenge.as_bytes()).into()
}

#[cfg(test)]
mod tests {
    use super::*;

    // The example of RFC 7636 appendix B.
    const VERIFIER: &str = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const CHALLENGE: &str = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    #[test]
    fn the_rfc_example_verifies() {
        assert!(is_valid_challenge(CHALLENGE));
        assert!(verifies(VERIFIER, CHALLENGE));
    }

    #[test]
    fn another_verifier_does_not() {
        let other = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXX";
        assert!(!verifies(other, CHALLENGE));
    }

    #[test]
    fn malformed_values_are_refused() {
        assert!(!verifies("short", CHALLENGE));
        assert!(!verifies(&format!("{VERIFIER}!"), CHALLENGE));
        assert!(!is_valid_challenge("plain-text-challenge"));
    }
}
