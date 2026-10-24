//! Cross-site request forgery protection by origin.
//!
//! The sites of Olauda share `olauda.com`, so `SameSite` does not stop one of
//! them from sending a request with another's cookies. A request that changes
//! something and carries cookies therefore has to name, in `Origin`, the one
//! site the cookies were set for. Every browser sends `Origin` with such
//! requests; a request without cookies cannot act as anyone and needs none.

use crate::{error::AppError, state::AppState};
use axum::{
    extract::{Request, State},
    http::{HeaderMap, Method, header},
    middleware::Next,
    response::Response,
};

/// The session cookie belongs to the web app, so a changing request that
/// carries it has to come from the web app's exact origin. Native apps
/// authenticate with a bearer token and send no cookies.
pub async fn require_app_origin(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if allows(
        request.method(),
        request.headers(),
        &state.config.app_origin,
    ) {
        Ok(next.run(request).await)
    } else {
        Err(AppError::forbidden("Cross-origin request refused."))
    }
}

pub fn allows(method: &Method, headers: &HeaderMap, cookie_origin: &str) -> bool {
    let safe = matches!(*method, Method::GET | Method::HEAD | Method::OPTIONS);
    if safe || !headers.contains_key(header::COOKIE) {
        return true;
    }

    headers
        .get(header::ORIGIN)
        .and_then(|origin| origin.to_str().ok())
        .is_some_and(|origin| origin == cookie_origin)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    const APP: &str = "https://app.example.com";

    fn headers(pairs: &[(header::HeaderName, &'static str)]) -> HeaderMap {
        pairs
            .iter()
            .map(|(name, value)| (name.clone(), HeaderValue::from_static(value)))
            .collect()
    }

    #[test]
    fn a_change_with_cookies_must_come_from_the_cookies_site() {
        let from_app = headers(&[(header::COOKIE, "s=1"), (header::ORIGIN, APP)]);
        let from_sibling = headers(&[
            (header::COOKIE, "s=1"),
            (header::ORIGIN, "https://evil.example.com"),
        ]);
        let without_origin = headers(&[(header::COOKIE, "s=1")]);

        assert!(allows(&Method::POST, &from_app, APP));
        assert!(!allows(&Method::POST, &from_sibling, APP));
        assert!(!allows(&Method::DELETE, &without_origin, APP));
    }

    #[test]
    fn reads_and_requests_without_cookies_pass() {
        let sibling = headers(&[
            (header::COOKIE, "s=1"),
            (header::ORIGIN, "https://evil.example.com"),
        ]);
        let bearer = headers(&[(header::ORIGIN, "capacitor://localhost")]);

        assert!(allows(&Method::GET, &sibling, APP));
        assert!(allows(&Method::POST, &bearer, APP));
    }
}
