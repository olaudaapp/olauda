use crate::error::AppError;
use std::str::FromStr;

/// Letters and digits without the ones that look alike (0 and O, I and l).
/// No punctuation, which messengers may cut off the end of a link.
const ALPHABET: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/// As short as a link people share can be, as holding it is all it takes to
/// join. A guess can only be checked by asking the API, so its speed is the
/// attacker's: with 100,000 invites open and 10,000 guesses a second, finding
/// one of them takes about 46,000 years. With 10 characters it would take 14.
const TOKEN_CHARS: usize = 12;

/// The hex tokens of invites created before 2026-12-28. The last of them
/// expire a week after the shorter ones went live; drop the format then.
const HEX_TOKEN_CHARS: usize = 64;

/// A syntactically valid invite token. Malformed input is rejected before it
/// reaches the database, with the same error as an unknown token so callers
/// cannot tell the two apart.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InviteToken(String);

impl InviteToken {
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
}

impl FromStr for InviteToken {
    type Err = AppError;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let well_formed = match raw.len() {
            TOKEN_CHARS => raw.bytes().all(|b| ALPHABET.contains(&b)),
            HEX_TOKEN_CHARS => raw.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')),
            _ => false,
        };

        if well_formed {
            Ok(Self(raw.to_owned()))
        } else {
            Err(AppError::InvalidInvite)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_tokens_round_trip_through_parse() {
        let token = InviteToken::generate();
        assert_eq!(token.as_str().parse::<InviteToken>().unwrap(), token);
        assert_ne!(token, InviteToken::generate());
    }

    #[test]
    fn guessing_an_open_invite_takes_millennia() {
        const OPEN_INVITES: f64 = 100_000.0;
        const GUESSES_PER_YEAR: f64 = 10_000.0 * 60.0 * 60.0 * 24.0 * 365.0;

        let tokens = (ALPHABET.len() as f64).powf(TOKEN_CHARS as f64);
        let years = tokens / OPEN_INVITES / GUESSES_PER_YEAR;
        assert!(years > 10_000.0, "only {years} years");
    }

    #[test]
    fn links_shared_before_tokens_got_shorter_still_parse() {
        assert!("0a".repeat(32).parse::<InviteToken>().is_ok());
    }

    #[test]
    fn rejects_malformed_tokens() {
        assert!("a".repeat(TOKEN_CHARS).parse::<InviteToken>().is_ok());

        for raw in [
            "",
            "abc",
            &"a".repeat(TOKEN_CHARS - 1),
            &"a".repeat(TOKEN_CHARS + 1),
            &"0".repeat(TOKEN_CHARS),
            &"l".repeat(TOKEN_CHARS),
            &format!("{}'", "a".repeat(TOKEN_CHARS - 1)),
            &format!("{}é", "a".repeat(TOKEN_CHARS - 2)),
            &"a".repeat(HEX_TOKEN_CHARS + 1),
            &"A".repeat(HEX_TOKEN_CHARS),
            &"g".repeat(HEX_TOKEN_CHARS),
        ] {
            assert!(raw.parse::<InviteToken>().is_err(), "accepted {raw:?}");
        }
    }
}
