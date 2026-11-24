//! Answers to an authorization request at the client's redirect URI.

use url::Url;

/// Where the browser goes when the redirect URI cannot be parsed, which a
/// registered one always can.
const ERROR_PAGE: &str = "/error";

/// Answers the client at its redirect URI, naming this server as the issuer
/// (RFC 9207), so a client talking to several servers cannot be confused.
pub struct Reply<'a> {
    redirect_uri: &'a str,
    state: Option<&'a str>,
    issuer: &'a str,
}

impl<'a> Reply<'a> {
    pub fn new(issuer: &'a str, redirect_uri: &'a str, state: Option<&'a str>) -> Self {
        Self {
            redirect_uri,
            state,
            issuer,
        }
    }

    pub fn code(&self, code: &str) -> String {
        self.url(&[("code", code)])
    }

    pub fn error(&self, error: &str) -> String {
        self.url(&[("error", error)])
    }

    fn url(&self, params: &[(&str, &str)]) -> String {
        let Ok(mut url) = Url::parse(self.redirect_uri) else {
            return ERROR_PAGE.to_owned();
        };
        {
            let mut query = url.query_pairs_mut();
            for (key, value) in params {
                query.append_pair(key, value);
            }
            if let Some(state) = self.state {
                query.append_pair("state", state);
            }
            query.append_pair("iss", self.issuer);
        }
        url.into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_code_carries_the_state_and_the_issuer() {
        let reply = Reply::new(
            "https://auth.example.com",
            "https://client.example/cb?x=1",
            Some("s1"),
        );

        assert_eq!(
            reply.code("c1"),
            "https://client.example/cb?x=1&code=c1&state=s1&iss=https%3A%2F%2Fauth.example.com"
        );
    }
}
