//! The events this server publishes for other services, and the contract they
//! read them by.
//!
//! What changes a session or how an account signs in records its event in
//! the same transaction (`event_outbox`, 0007_event_outbox.sql), whichever
//! path changed it; [`relay`] hands the events to the event broker. They go
//! out on one Redis stream, [`STREAM`], each entry holding an [`AuthEvent`]
//! as JSON in its [`EVENT_FIELD`]. Consumers read it with a consumer group of
//! their own and may see an event more than once, so they handle each
//! idempotently. An event names what changed, never more: a consumer that
//! needs the account's state asks the service API for it.
//!
//! The contract is committed as `asyncapi.json`; consumers test their copies
//! of these types against it.

pub mod relay;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

/// The stream every event of this server goes out on. Keys under `auth:` are
/// this server's alone: the broker lets no other service write them.
pub const STREAM: &str = "auth:events";
/// The entry field that holds the [`AuthEvent`].
pub const EVENT_FIELD: &str = "event";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AuthEvent {
    /// Stays the same when the event is delivered again.
    pub id: Uuid,
    pub occurred_at: DateTime<Utc>,
    pub change: AuthChange,
}

/// What changed. A consumer acknowledges a `type` it does not know without
/// acting on it, so a new one can be added before every consumer handles it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum AuthChange {
    /// Someone signed in: a new refresh token family.
    SessionStarted(SessionRef),
    /// A session ended, whichever way: a sign-out, a revocation, a password
    /// reset, reuse detection. Its refresh token is refused from now on.
    SessionEnded(SessionRef),
    /// How the account signs in changed: a password, a passkey, a Google
    /// link, two-factor authentication or its recovery codes.
    SignInMethodsChanged(AccountRef),
    /// The account's email address changed. Whoever keeps a copy of it asks
    /// for the new one.
    EmailChanged(AccountRef),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionRef {
    pub user_id: Uuid,
    /// The refresh token family, the tokens' `sid`.
    pub session_id: Uuid,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountRef {
    pub user_id: Uuid,
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;
    use utoipa::OpenApi;

    #[derive(OpenApi)]
    #[openapi(components(schemas(AuthEvent, AuthChange, SessionRef, AccountRef)))]
    struct EventSchemas;

    /// The AsyncAPI description of the events, committed as `asyncapi.json`.
    fn asyncapi() -> serde_json::Value {
        let schemas = serde_json::to_value(EventSchemas::openapi().components)
            .expect("serializable schemas")["schemas"]
            .take();
        let description = format!(
            "What changed at the authorization server, for the services that keep state of their \
             own about it. Each entry of the Redis stream holds one AuthEvent as JSON in its \
             `{EVENT_FIELD}` field. Delivery is at least once: consumers read with a consumer \
             group of their own, handle each event idempotently by its id and acknowledge a type \
             they do not know."
        );

        serde_json::json!({
            "asyncapi": "3.0.0",
            "info": {
                "title": "Olauda Authorization Server Events",
                "version": "1",
                "description": description,
            },
            "channels": {
                "authEvents": {
                    "address": STREAM,
                    "description": "A Redis stream. Entries stay for seven days.",
                    "x-entry-field": EVENT_FIELD,
                    "messages": { "authEvent": { "$ref": "#/components/messages/AuthEvent" } },
                },
            },
            "operations": {
                "publishAuthEvent": {
                    "action": "send",
                    "channel": { "$ref": "#/channels/authEvents" },
                    "messages": [{ "$ref": "#/channels/authEvents/messages/authEvent" }],
                },
            },
            "components": {
                "messages": {
                    "AuthEvent": {
                        "name": "AuthEvent",
                        "contentType": "application/json",
                        "payload": { "$ref": "#/components/schemas/AuthEvent" },
                    },
                },
                "schemas": schemas,
            },
        })
    }

    /// The committed contract consumers are tested against. Run
    /// `UPDATE_OPENAPI=1 cargo test` after changing an event to rewrite it.
    #[test]
    fn committed_contract_matches_the_events() {
        let generated = serde_json::to_string_pretty(&asyncapi()).expect("serializable") + "\n";
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("asyncapi.json");

        if std::env::var_os("UPDATE_OPENAPI").is_some() {
            std::fs::write(&path, generated).expect("writable asyncapi.json");
            return;
        }

        let committed = std::fs::read_to_string(&path).unwrap_or_default();
        assert!(
            committed == generated,
            "asyncapi.json is outdated; run `UPDATE_OPENAPI=1 cargo test`"
        );
    }

    #[test]
    fn every_reference_resolves() {
        let contract = asyncapi();
        let mut references = Vec::new();
        collect_references(&contract, &mut references);

        for reference in references {
            let target = reference
                .trim_start_matches('#')
                .split('/')
                .skip(1)
                .fold(&contract, |node, segment| &node[segment]);
            assert!(!target.is_null(), "{reference} is not defined");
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

    /// The triggers of 0007_event_outbox.sql and 0016_email_change.sql build
    /// the payloads in SQL.
    #[test]
    fn the_outbox_payloads_are_changes() {
        let user = "00000000-0000-0000-0000-000000000001";
        let session = "00000000-0000-0000-0000-0000000000f1";
        let user_id = Uuid::parse_str(user).unwrap();
        let session_id = Uuid::parse_str(session).unwrap();

        let parse = |json: String| serde_json::from_str::<AuthChange>(&json).unwrap();
        assert_eq!(
            parse(format!(
                r#"{{"type": "sessionStarted", "userId": "{user}", "sessionId": "{session}"}}"#
            )),
            AuthChange::SessionStarted(SessionRef {
                user_id,
                session_id
            })
        );
        assert_eq!(
            parse(format!(
                r#"{{"type": "sessionEnded", "userId": "{user}", "sessionId": "{session}"}}"#
            )),
            AuthChange::SessionEnded(SessionRef {
                user_id,
                session_id
            })
        );
        assert_eq!(
            parse(format!(
                r#"{{"type": "signInMethodsChanged", "userId": "{user}"}}"#
            )),
            AuthChange::SignInMethodsChanged(AccountRef { user_id })
        );
        assert_eq!(
            parse(format!(r#"{{"type": "emailChanged", "userId": "{user}"}}"#)),
            AuthChange::EmailChanged(AccountRef { user_id })
        );
    }
}
