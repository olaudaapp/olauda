//! What the authorization server announces about sessions, sign-in methods
//! and addresses, from its stream on the event broker. An ended session ends
//! its web session here as well, a changed address is copied, and every open
//! screen of the account updates.
//! A lost event costs nothing lasting: an ended web session still ends at its
//! next refresh.
//!
//! The types are the API's copies of the authorization server's events,
//! held to its `asyncapi.json` by the contract test below.

use crate::{
    common::event_consumer::{self, EventHandler, Subscription},
    identity::{client::AuthServerClient, ended_sessions, users, web_session},
    push,
    realtime::event::{AccountTopic, AdminUserTopic, Notice, publish},
    state::AppState,
    widgets,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use sqlx::PgPool;
use std::collections::{BTreeMap, BTreeSet};
use utoipa::ToSchema;
use uuid::Uuid;

pub const SUBSCRIPTION: Subscription = Subscription {
    stream: "auth:events",
    group: "app",
    field: "event",
};

#[derive(Debug, Clone, PartialEq, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AuthEvent {
    /// Stays the same when the event is delivered again.
    pub id: Uuid,
    pub occurred_at: DateTime<Utc>,
    #[schema(value_type = AuthChange)]
    pub change: Announced,
}

/// A change this API knows, or one the authorization server announces that
/// it does not know yet. That one is acknowledged without acting on it.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum Announced {
    Known(AuthChange),
    Unknown(serde_json::Value),
}

/// What changed. A consumer acknowledges a `type` it does not know without
/// acting on it, so a new one can be added before every consumer handles it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, ToSchema)]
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

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SessionRef {
    pub user_id: Uuid,
    /// The refresh token family, the tokens' `sid`.
    pub session_id: Uuid,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AccountRef {
    pub user_id: Uuid,
}

impl AuthChange {
    fn user_id(&self) -> Uuid {
        match self {
            Self::SessionStarted(session) | Self::SessionEnded(session) => session.user_id,
            Self::SignInMethodsChanged(account) | Self::EmailChanged(account) => account.user_id,
        }
    }
}

pub fn spawn(state: &AppState) {
    event_consumer::spawn(
        state.event_broker.clone(),
        SUBSCRIPTION,
        AuthEventHandler {
            db: state.db.clone(),
            auth_server: state.auth_server.clone(),
        },
    );
}

struct AuthEventHandler {
    db: PgPool,
    auth_server: AuthServerClient,
}

impl EventHandler for AuthEventHandler {
    type Event = AuthEvent;

    async fn handle(&self, events: Vec<AuthEvent>) -> anyhow::Result<()> {
        let mut tx = self.db.begin().await?;
        for (user_id, ended) in ended_sessions_by_user(&events) {
            for &session_id in &ended {
                web_session::end_family(&mut *tx, user_id, session_id).await?;
            }
            if !ended.is_empty() {
                ended_sessions::record(&mut tx, &ended).await?;
                push::forget_devices(&mut tx, &ended).await?;
                widgets::forget_tokens(&mut tx, &ended).await?;
            }
            // After the sessions ended, so open streams recheck an ended one.
            publish(
                &mut *tx,
                [
                    Notice::account(user_id, AccountTopic::Security),
                    Notice::admin_user(user_id, AdminUserTopic::Sessions),
                ],
            )
            .await?;
        }
        tx.commit().await?;

        for user_id in changed_addresses(&events) {
            users::refresh_email(&self.db, &self.auth_server, user_id).await?;
        }
        Ok(())
    }
}

/// Every account whose address changed, once.
fn changed_addresses(events: &[AuthEvent]) -> BTreeSet<Uuid> {
    events
        .iter()
        .filter_map(|event| match &event.change {
            Announced::Known(AuthChange::EmailChanged(account)) => Some(account.user_id),
            _ => None,
        })
        .collect()
}

/// Every account the events concern, once, with the sessions of it that
/// ended. A revocation of many sessions, such as after a password reset,
/// updates the account's screens once.
fn ended_sessions_by_user(events: &[AuthEvent]) -> BTreeMap<Uuid, Vec<Uuid>> {
    let mut by_user: BTreeMap<Uuid, Vec<Uuid>> = BTreeMap::new();
    for event in events {
        let Announced::Known(change) = &event.change else {
            tracing::debug!(
                "Ignoring the unknown authorization server event {}",
                event.id
            );
            continue;
        };
        let ended = by_user.entry(change.user_id()).or_default();
        if let AuthChange::SessionEnded(session) = change
            && !ended.contains(&session.session_id)
        {
            ended.push(session.session_id);
        }
    }
    by_user
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(change: AuthChange) -> AuthEvent {
        AuthEvent {
            id: Uuid::new_v4(),
            occurred_at: DateTime::UNIX_EPOCH,
            change: Announced::Known(change),
        }
    }

    fn session(user: u128, session: u128) -> SessionRef {
        SessionRef {
            user_id: Uuid::from_u128(user),
            session_id: Uuid::from_u128(session),
        }
    }

    #[test]
    fn events_merge_into_one_change_per_account() {
        let events = [
            event(AuthChange::SessionEnded(session(1, 10))),
            event(AuthChange::SessionStarted(session(2, 20))),
            event(AuthChange::SessionEnded(session(1, 11))),
            event(AuthChange::SessionEnded(session(1, 10))),
            event(AuthChange::SignInMethodsChanged(AccountRef {
                user_id: Uuid::from_u128(3),
            })),
            AuthEvent {
                change: Announced::Unknown(serde_json::json!({ "type": "nameChanged" })),
                ..event(AuthChange::SessionEnded(session(4, 40)))
            },
        ];

        assert_eq!(
            ended_sessions_by_user(&events),
            BTreeMap::from([
                (
                    Uuid::from_u128(1),
                    vec![Uuid::from_u128(10), Uuid::from_u128(11)]
                ),
                (Uuid::from_u128(2), vec![]),
                (Uuid::from_u128(3), vec![]),
            ])
        );
    }

    #[test]
    fn a_changed_address_is_copied_once_per_account() {
        let changed = |user: u128| {
            event(AuthChange::EmailChanged(AccountRef {
                user_id: Uuid::from_u128(user),
            }))
        };
        let events = [
            changed(2),
            event(AuthChange::SessionStarted(session(1, 10))),
            changed(2),
        ];

        assert_eq!(
            changed_addresses(&events),
            BTreeSet::from([Uuid::from_u128(2)])
        );
    }

    #[test]
    fn an_unknown_change_still_reads_as_an_event() {
        let json = r#"{"id":"00000000-0000-0000-0000-000000000001","occurredAt":"2026-10-24T12:00:00Z","change":{"type":"nameChanged","userId":"00000000-0000-0000-0000-000000000002"}}"#;
        let event: AuthEvent = serde_json::from_str(json).unwrap();
        assert!(matches!(event.change, Announced::Unknown(_)));
    }

    #[test]
    fn a_known_change_reads_with_its_fields() {
        let json = r#"{"id":"00000000-0000-0000-0000-000000000001","occurredAt":"2026-10-24T12:00:00Z","change":{"type":"sessionEnded","userId":"00000000-0000-0000-0000-000000000002","sessionId":"00000000-0000-0000-0000-000000000003"}}"#;
        let event: AuthEvent = serde_json::from_str(json).unwrap();
        assert_eq!(
            event.change,
            Announced::Known(AuthChange::SessionEnded(session(2, 3)))
        );
    }

    /// The API's copies against the contract the authorization server
    /// publishes, so neither side can change a field the other still reads.
    #[test]
    fn the_copies_match_the_authorization_servers_events() {
        const AUTH_SERVER_ASYNCAPI: &str = include_str!("../../../auth/server/asyncapi.json");
        let published: serde_json::Value = serde_json::from_str(AUTH_SERVER_ASYNCAPI).unwrap();
        let components = &published["components"]["schemas"];
        let channel = &published["channels"]["authEvents"];

        fn schema_of<T: ToSchema>() -> (String, serde_json::Value) {
            (
                T::name().into_owned(),
                serde_json::to_value(T::schema()).unwrap(),
            )
        }
        let copies = [
            schema_of::<AuthEvent>(),
            schema_of::<AuthChange>(),
            schema_of::<SessionRef>(),
            schema_of::<AccountRef>(),
        ];

        let drifted: Vec<&str> = copies
            .iter()
            .filter(|(name, schema)| &components[name.as_str()] != schema)
            .map(|(name, _)| name.as_str())
            .collect();
        assert!(
            drifted.is_empty(),
            "differ from services/auth/server/asyncapi.json: {drifted:?}"
        );
        assert_eq!(channel["address"], SUBSCRIPTION.stream);
        assert_eq!(channel["x-entry-field"], SUBSCRIPTION.field);
    }
}
