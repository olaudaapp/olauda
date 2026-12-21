//! Every route of the authorization server together with its OpenAPI
//! description, assembled in one place so the two cannot drift apart. The
//! description is committed as `openapi.json`; the auth client's types are
//! generated from it.

use crate::{
    account_actions, agents, auth,
    common::{origin_check::require_own_origin, rate_limit},
    error::ErrorBody,
    health, internal, mfa, network_blocks, oauth,
    oidc::{self, error::no_store},
    passkeys,
    state::AppState,
};
use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, Method, StatusCode, header},
    middleware,
};
use std::time::Duration;
use tower_http::{cors::CorsLayer, timeout::TimeoutLayer};
use utoipa::{
    OpenApi,
    openapi::{
        self, Ref, RefOr,
        path::{Operation, PathItem},
        response::Response,
    },
};
use utoipa_axum::router::OpenApiRouter;

/// Every request of this server is small JSON or a form.
const DEFAULT_BODY_LIMIT_BYTES: usize = 64 * 1024;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

/// Where the native apps' web views run: Capacitor serves the bundled app from
/// `capacitor://localhost` on iOS and `https://localhost` on Android.
pub const NATIVE_APP_ORIGINS: [&str; 2] = ["capacitor://localhost", "https://localhost"];

#[derive(OpenApi)]
#[openapi(
    info(title = "Olauda Authorization Server"),
    components(schemas(ErrorBody))
)]
struct ApiDoc;

/// The server's routes and their description.
pub fn router(state: &AppState) -> (Router<AppState>, openapi::OpenApi) {
    // The native apps call the protocol endpoints from their web view. They
    // send no cookies there, so no credentials are allowed.
    let native_cors = CorsLayer::new()
        .allow_origin(NATIVE_APP_ORIGINS.map(HeaderValue::from_static))
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);

    let protocol = oidc::routes::router()
        .merge(agents::routes::protocol_router())
        .layer(native_cors);

    // The auth client runs on this server's own origin and signs in with its
    // cookies, so a request carrying them has to come from there.
    let auth_client = OpenApiRouter::new()
        .merge(auth::routes::auth_client_router())
        .merge(passkeys::routes::auth_client_router())
        .merge(oauth::routes::auth_client_router())
        .merge(account_actions::routes::auth_client_router())
        .merge(agents::routes::auth_client_router())
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_own_origin,
        ))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            network_blocks::blocklist::reject_blocked_networks,
        ))
        // Among them are authenticator secrets, recovery codes and links that
        // carry a code.
        .route_layer(middleware::map_response(
            async |mut response: axum::response::Response| {
                no_store(&mut response);
                response
            },
        ));

    // Reached by the API only: every route takes a service token.
    let service = OpenApiRouter::new()
        .merge(auth::routes::internal_router())
        .merge(mfa::routes::internal_router())
        .merge(passkeys::routes::internal_router())
        .merge(oauth::routes::internal_router())
        .merge(account_actions::routes::internal_router())
        .merge(agents::routes::internal_router())
        .merge(network_blocks::routes::internal_router())
        .merge(internal::routes::router());

    let (router, mut doc) = OpenApiRouter::with_openapi(ApiDoc::openapi())
        .merge(protocol)
        .merge(auth_client)
        .merge(oauth::routes::provider_router())
        .merge(health::router())
        .nest("/internal", service)
        .route_layer(TimeoutLayer::with_status_code(
            StatusCode::REQUEST_TIMEOUT,
            REQUEST_TIMEOUT,
        ))
        .layer(DefaultBodyLimit::max(DEFAULT_BODY_LIMIT_BYTES))
        .layer(rate_limit::global())
        .split_for_parts();

    document_conventions(&mut doc);
    (router, doc)
}

/// Adds what holds for every route, so no handler has to repeat it: group
/// routes take their group's id, and every failure answers with an
/// [`ErrorBody`].
fn document_conventions(doc: &mut openapi::OpenApi) {
    let error = RefOr::Ref(Ref::from_schema_name("ErrorBody"));
    let error_response: RefOr<Response> = Response::builder()
        .description("The request failed")
        .content(
            "application/json",
            openapi::Content::builder().schema(Some(error)).build(),
        )
        .build()
        .into();

    doc.info.description = Some(
        "Sign-in for Olauda: OpenID Connect, the auth client's API and the service API the Olauda API manages accounts with."
            .to_owned(),
    );
    doc.info.license = None;

    for item in doc.paths.paths.values_mut() {
        for operation in operations_mut(item) {
            let responses = &mut operation.responses.responses;
            for (status, response) in responses.iter_mut() {
                if let RefOr::T(response) = response
                    && response.description.is_empty()
                {
                    response.description = reason_phrase(status);
                }
            }
            responses
                .entry("default".to_owned())
                .or_insert_with(|| error_response.clone());
        }
    }
}

/// OpenAPI requires every response to be described; a plain success needs
/// nothing beyond its status.
fn reason_phrase(status: &str) -> String {
    status
        .parse()
        .ok()
        .and_then(|code| StatusCode::from_u16(code).ok())
        .and_then(|code| code.canonical_reason())
        .unwrap_or("Success")
        .to_owned()
}

fn operations_mut(item: &mut PathItem) -> impl Iterator<Item = &mut Operation> {
    [
        &mut item.get,
        &mut item.put,
        &mut item.post,
        &mut item.delete,
        &mut item.options,
        &mut item.head,
        &mut item.patch,
        &mut item.trace,
        &mut item.query,
    ]
    .into_iter()
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, extract::Request};
    use std::{collections::HashSet, path::Path};
    use tower::ServiceExt;

    /// The committed description the client is generated from. Run
    /// `UPDATE_OPENAPI=1 cargo test` after changing the API to rewrite it.
    #[tokio::test]
    async fn committed_description_matches_the_routes() {
        let (_, doc) = router(&AppState::for_tests());
        let generated = doc.to_pretty_json().expect("serializable description") + "\n";
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("openapi.json");

        if std::env::var_os("UPDATE_OPENAPI").is_some() {
            std::fs::write(&path, generated).expect("writable openapi.json");
            return;
        }

        let committed = std::fs::read_to_string(&path).unwrap_or_default();
        assert!(
            committed == generated,
            "openapi.json is outdated; run `UPDATE_OPENAPI=1 cargo test` and regenerate the client"
        );
    }

    /// Its answers carry authenticator secrets, recovery codes and links with
    /// a code in them.
    #[tokio::test]
    async fn no_answer_to_the_auth_client_may_be_cached() {
        let state = AppState::for_tests();
        let (routes, _) = router(&state);
        let request = Request::get("/auth/account-action")
            .header("x-forwarded-for", "192.0.2.1")
            .body(Body::empty())
            .unwrap();

        let response = routes.with_state(state).oneshot(request).await.unwrap();

        assert_ne!(response.status(), StatusCode::NOT_FOUND);
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    }

    #[tokio::test]
    async fn every_operation_has_its_own_id() {
        let (_, mut doc) = router(&AppState::for_tests());
        let mut seen = HashSet::new();

        for (path, item) in &mut doc.paths.paths {
            for operation in operations_mut(item) {
                let id = operation.operation_id.clone().unwrap_or_default();
                assert!(
                    seen.insert(id.clone()),
                    "{id} is used twice, again at {path}"
                );
            }
        }
    }

    #[tokio::test]
    async fn every_reference_resolves() {
        let (_, doc) = router(&AppState::for_tests());
        let json = serde_json::to_value(&doc).expect("serializable description");
        let schemas = &json["components"]["schemas"];

        let mut references = Vec::new();
        collect_references(&json, &mut references);
        for reference in references {
            let name = reference.trim_start_matches("#/components/schemas/");
            assert!(schemas.get(name).is_some(), "{reference} is not defined");
        }
    }

    fn collect_references(value: &serde_json::Value, found: &mut Vec<String>) {
        match value {
            serde_json::Value::Object(map) => {
                if let Some(serde_json::Value::String(reference)) = map.get("$ref") {
                    found.push(reference.clone());
                }
                map.values().for_each(|v| collect_references(v, found));
            }
            serde_json::Value::Array(items) => {
                items.iter().for_each(|v| collect_references(v, found));
            }
            _ => {}
        }
    }
}
