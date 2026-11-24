//! Which registrations of AI assistants are accepted (RFC 7591), checked
//! before anything is stored.
//!
//! Anyone may register, so nothing a registration says is trusted: the name
//! is shown together with the host its codes go to, which only the owner of
//! that host can receive, and every authorization asks the user.

use super::dto::{ClientRegistrationRequest, RegistrationErrorCode};
use url::{Host, Url};

pub const MAX_REDIRECT_URIS: usize = 5;
pub const MAX_NAME_CHARS: usize = 64;
const MAX_REDIRECT_URI_LEN: usize = 2000;

/// The only grants an assistant gets: codes with PKCE, then refreshes.
pub const GRANT_TYPES: [&str; 2] = ["authorization_code", "refresh_token"];
pub const RESPONSE_TYPES: [&str; 1] = ["code"];
/// Assistants hold no secret; PKCE binds their codes to them.
pub const AUTH_METHOD: &str = "none";

/// Schemes no app can claim, or that run or reveal something in the browser
/// instead of handing the code to an app.
const FORBIDDEN_SCHEMES: [&str; 10] = [
    "javascript",
    "data",
    "file",
    "vbscript",
    "blob",
    "about",
    "ftp",
    "ws",
    "wss",
    "mailto",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ValidRegistration {
    pub name: String,
    pub redirect_uris: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RegistrationError {
    pub code: RegistrationErrorCode,
    pub description: &'static str,
}

impl RegistrationError {
    const fn redirect_uri(description: &'static str) -> Self {
        Self {
            code: RegistrationErrorCode::InvalidRedirectUri,
            description,
        }
    }

    const fn metadata(description: &'static str) -> Self {
        Self {
            code: RegistrationErrorCode::InvalidClientMetadata,
            description,
        }
    }
}

/// The registration as it is stored, or why it is refused. A client asking
/// to authenticate with a secret is registered as a public client all the
/// same and told so in the answer (RFC 7591 section 3.2.1).
pub fn validate(
    request: &ClientRegistrationRequest,
) -> Result<ValidRegistration, RegistrationError> {
    let only = |requested: &Option<Vec<String>>, allowed: &[&str]| {
        requested
            .iter()
            .flatten()
            .all(|value| allowed.contains(&value.as_str()))
    };
    if !only(&request.grant_types, &GRANT_TYPES) {
        return Err(RegistrationError::metadata(
            "Only authorization_code and refresh_token are supported.",
        ));
    }
    if !only(&request.response_types, &RESPONSE_TYPES) {
        return Err(RegistrationError::metadata(
            "Only the code response type is supported.",
        ));
    }

    if request.redirect_uris.is_empty() || request.redirect_uris.len() > MAX_REDIRECT_URIS {
        return Err(RegistrationError::redirect_uri(
            "Register one to five redirect URIs.",
        ));
    }
    for uri in &request.redirect_uris {
        check_redirect_uri(uri)?;
    }

    let name = request
        .client_name
        .as_deref()
        .map(clean_name)
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| display_host(&request.redirect_uris[0]));

    Ok(ValidRegistration {
        name,
        redirect_uris: request.redirect_uris.clone(),
    })
}

/// Web clients receive codes over HTTPS, local ones on the loopback interface
/// or a scheme of their app (RFC 8252 sections 7.1 and 7.3).
fn check_redirect_uri(uri: &str) -> Result<(), RegistrationError> {
    if uri.len() > MAX_REDIRECT_URI_LEN {
        return Err(RegistrationError::redirect_uri(
            "A redirect URI is too long.",
        ));
    }
    let url = Url::parse(uri)
        .map_err(|_| RegistrationError::redirect_uri("A redirect URI is not an absolute URI."))?;
    if url.fragment().is_some() {
        return Err(RegistrationError::redirect_uri(
            "A redirect URI must not have a fragment.",
        ));
    }

    match url.scheme() {
        "https" if url.host().is_some() => Ok(()),
        "http" if is_loopback(&url) => Ok(()),
        "http" | "https" => Err(RegistrationError::redirect_uri(
            "HTTP is only allowed for loopback redirect URIs.",
        )),
        scheme if FORBIDDEN_SCHEMES.contains(&scheme) => Err(RegistrationError::redirect_uri(
            "The redirect URI's scheme is not allowed.",
        )),
        _ => Ok(()),
    }
}

fn is_loopback(url: &Url) -> bool {
    match url.host() {
        Some(Host::Domain(domain)) => domain == "localhost",
        Some(Host::Ipv4(ip)) => ip.is_loopback(),
        Some(Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    }
}

/// The name on one line without control characters, cut to a length the
/// pages can show.
fn clean_name(name: &str) -> String {
    let single_line: String = name
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    single_line
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(MAX_NAME_CHARS)
        .collect()
}

/// Who receives an assistant's codes, as the user is shown it: the host of a
/// web redirect URI, or the scheme an app claimed.
pub fn display_host(redirect_uri: &str) -> String {
    let Ok(url) = Url::parse(redirect_uri) else {
        return redirect_uri.chars().take(MAX_NAME_CHARS).collect();
    };
    match url.host_str() {
        Some(host) if matches!(url.scheme(), "http" | "https") => host.to_owned(),
        _ => format!("{}:", url.scheme()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(uris: &[&str]) -> ClientRegistrationRequest {
        ClientRegistrationRequest {
            redirect_uris: uris.iter().map(|uri| (*uri).to_owned()).collect(),
            client_name: Some("Claude".to_owned()),
            grant_types: None,
            response_types: None,
        }
    }

    fn refusal(uris: &[&str]) -> RegistrationErrorCode {
        validate(&request(uris)).unwrap_err().code
    }

    #[test]
    fn a_web_assistant_registers_with_https() {
        let valid = validate(&request(&["https://claude.ai/api/mcp/auth_callback"])).unwrap();
        assert_eq!(valid.name, "Claude");
        assert_eq!(
            valid.redirect_uris,
            ["https://claude.ai/api/mcp/auth_callback"]
        );
    }

    #[test]
    fn local_assistants_use_the_loopback_interface_or_their_scheme() {
        assert!(validate(&request(&["http://127.0.0.1:33418/callback"])).is_ok());
        assert!(validate(&request(&["http://localhost:6274/oauth/callback"])).is_ok());
        assert!(validate(&request(&["http://[::1]/cb"])).is_ok());
        assert!(validate(&request(&["cursor://anysphere.cursor-mcp/oauth/callback"])).is_ok());
    }

    #[test]
    fn redirect_uris_that_leak_codes_are_refused() {
        let invalid = RegistrationErrorCode::InvalidRedirectUri;
        assert_eq!(refusal(&["http://claude.example/callback"]), invalid);
        assert_eq!(refusal(&["javascript:alert(1)"]), invalid);
        assert_eq!(refusal(&["data:text/html,hi"]), invalid);
        assert_eq!(refusal(&["https://claude.ai/cb#fragment"]), invalid);
        assert_eq!(refusal(&["/relative/callback"]), invalid);
        assert_eq!(refusal(&[]), invalid);
        assert_eq!(
            refusal(&["https://a.example/1"; MAX_REDIRECT_URIS + 1]),
            invalid
        );
    }

    #[test]
    fn grants_beyond_codes_and_refreshes_are_refused() {
        let mut asking = request(&["https://claude.ai/cb"]);
        asking.grant_types = Some(vec!["client_credentials".to_owned()]);
        assert_eq!(
            validate(&asking).unwrap_err().code,
            RegistrationErrorCode::InvalidClientMetadata
        );

        asking.grant_types = Some(GRANT_TYPES.map(str::to_owned).to_vec());
        assert!(validate(&asking).is_ok());
    }

    #[test]
    fn the_name_fits_on_one_line_and_defaults_to_the_host() {
        let mut named = request(&["https://claude.ai/cb"]);
        named.client_name = Some(format!("Claude\n\u{7}{}", "x".repeat(100)));
        let name = validate(&named).unwrap().name;
        assert!(name.starts_with("Claude x"));
        assert_eq!(name.chars().count(), MAX_NAME_CHARS);

        named.client_name = Some("   ".to_owned());
        assert_eq!(validate(&named).unwrap().name, "claude.ai");
    }

    #[test]
    fn the_user_sees_who_receives_the_codes() {
        assert_eq!(
            display_host("https://claude.ai/api/mcp/auth_callback"),
            "claude.ai"
        );
        assert_eq!(display_host("http://127.0.0.1:33418/cb"), "127.0.0.1");
        assert_eq!(display_host("cursor://anysphere.cursor-mcp/cb"), "cursor:");
    }
}
