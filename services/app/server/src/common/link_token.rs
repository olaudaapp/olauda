use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::str::FromStr;
use thiserror::Error;

/// Letters and digits without the ones that look alike (0 and O, I and l).
/// No punctuation, which messengers may cut off the end of a link.
const ALPHABET: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/// As short as a link people share can be, as holding it is all it takes to
/// open it. A guess can only be checked by asking the API, so its speed is the
/// attacker's: with 100,000 links open and 10,000 guesses a second, finding
/// one of them takes about 46,000 years. With 10 characters it would take 14.
const TOKEN_CHARS: usize = 12;

/// The secret in a link people share, such as an invite. Malformed input is
/// turned away before it reaches the database.
///
/// The app makes up the token of what it shares itself, because a browser
/// opens its share sheet only right after the tap, with the link ready.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(try_from = "String")]
pub struct LinkToken(String);

#[derive(Debug, Error)]
#[error("malformed link token")]
pub struct MalformedLinkToken;

impl LinkToken {
    pub fn generate() -> Self {
        Self(
            (0..TOKEN_CHARS)
                .map(|_| char::from(ALPHABET[rand::random_range(0..ALPHABET.len())]))
                .collect(),
        )
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// What the database keeps of a token nobody has to read again, so a copy
    /// of it holds no working link.
    pub fn digest(&self) -> String {
        hex::encode(Sha256::digest(self.0.as_bytes()))
    }
}

impl FromStr for LinkToken {
    type Err = MalformedLinkToken;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        if raw.len() == TOKEN_CHARS && raw.bytes().all(|b| ALPHABET.contains(&b)) {
            Ok(Self(raw.to_owned()))
        } else {
            Err(MalformedLinkToken)
        }
    }
}

impl TryFrom<String> for LinkToken {
    type Error = MalformedLinkToken;

    fn try_from(raw: String) -> Result<Self, Self::Error> {
        raw.parse()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_tokens_round_trip_through_parse() {
        let token = LinkToken::generate();
        assert_eq!(token.as_str().parse::<LinkToken>().unwrap(), token);
        assert_ne!(token, LinkToken::generate());
    }

    #[test]
    fn guessing_an_open_link_takes_millennia() {
        const OPEN_LINKS: f64 = 100_000.0;
        const GUESSES_PER_YEAR: f64 = 10_000.0 * 60.0 * 60.0 * 24.0 * 365.0;

        let tokens = (ALPHABET.len() as f64).powf(TOKEN_CHARS as f64);
        let years = tokens / OPEN_LINKS / GUESSES_PER_YEAR;
        assert!(years > 10_000.0, "only {years} years");
    }

    #[test]
    fn rejects_malformed_tokens() {
        assert!("a".repeat(TOKEN_CHARS).parse::<LinkToken>().is_ok());

        for raw in [
            "",
            "abc",
            &"a".repeat(TOKEN_CHARS - 1),
            &"a".repeat(TOKEN_CHARS + 1),
            &"0".repeat(TOKEN_CHARS),
            &"l".repeat(TOKEN_CHARS),
            &format!("{}'", "a".repeat(TOKEN_CHARS - 1)),
            &format!("{}é", "a".repeat(TOKEN_CHARS - 2)),
        ] {
            assert!(raw.parse::<LinkToken>().is_err(), "accepted {raw:?}");
        }
    }

    #[test]
    fn a_request_with_a_malformed_token_is_refused() {
        assert!(serde_json::from_str::<LinkToken>(r#""abc""#).is_err());
    }
}
