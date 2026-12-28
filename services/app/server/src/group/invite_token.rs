use crate::{common::link_token::LinkToken, error::AppError};
use std::str::FromStr;

/// The hex tokens of invites created before 2026-12-28. The last of them
/// expire a week after the shorter ones went live; drop the format then.
const HEX_TOKEN_CHARS: usize = 64;

/// A syntactically valid invite token. Malformed input is rejected with the
/// same error as an unknown token, so callers cannot tell the two apart.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InviteToken(String);

impl InviteToken {
    pub fn generate() -> Self {
        Self(LinkToken::generate().as_str().to_owned())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl FromStr for InviteToken {
    type Err = AppError;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let is_hex = raw.len() == HEX_TOKEN_CHARS
            && raw.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));

        if is_hex || raw.parse::<LinkToken>().is_ok() {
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
    }

    #[test]
    fn links_shared_before_tokens_got_shorter_still_parse() {
        assert!("0a".repeat(32).parse::<InviteToken>().is_ok());
    }

    #[test]
    fn rejects_malformed_tokens() {
        for raw in [
            "abc",
            &"a".repeat(HEX_TOKEN_CHARS + 1),
            &"A".repeat(HEX_TOKEN_CHARS),
            &"g".repeat(HEX_TOKEN_CHARS),
        ] {
            assert!(raw.parse::<InviteToken>().is_err(), "accepted {raw:?}");
        }
    }
}
