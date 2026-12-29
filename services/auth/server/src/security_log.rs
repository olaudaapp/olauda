//! The security audit log of sign-in (`security_events`): sign-ins and
//! changes to how an account is secured. What happens in groups and what
//! superadmins do is logged by the API in its own.
//!
//! Entries outlive the accounts they name, can be about attempts against no
//! known account, and are append-only in the database. An event is recorded
//! in the transaction of the change it describes wherever there is one, so a
//! change is never committed without its entry.

use crate::common::client::ClientInfo;
use ipnetwork::IpNetwork;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgExecutor;
use uuid::Uuid;

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, utoipa::ToSchema,
)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum Outcome {
    Success,
    Failure,
}

impl Outcome {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Success => "success",
            Self::Failure => "failure",
        }
    }
}

/// What happened. A kind fixes both the stored `event_type` and whether it
/// counts as a failure, so the two can never contradict each other.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecurityEventKind {
    SignIn,
    SignInFailed,
    /// A wrong password started a lock of password sign-ins.
    SignInLocked,
    SignOut,
    SecondFactorFailed,
    SecondFactorLocked,
    Reauth,
    ReauthFailed,
    ReauthLocked,
    /// A rotated refresh token came back, so its session was ended as stolen.
    RefreshTokenReused,

    AccountCreated,
    AccountDeleted,
    EmailChanged,
    PasswordChanged,
    PasswordSet,
    PasswordRemoved,
    PasswordResetRequested,
    PasswordReset,
    GoogleLinked,
    GoogleUnlinked,
    AppleLinked,
    AppleUnlinked,
    TwoFactorEnabled,
    TwoFactorDisabled,
    RecoveryCodesRegenerated,
    PasskeyAdded,
    PasskeyRemoved,
    /// The user agreed to connect an AI assistant.
    AgentConnected,
    AgentDisconnected,
}

impl SecurityEventKind {
    /// The stored `event_type` and outcome, decided together in one place.
    /// A failure shares the type of the success it failed at, so both are
    /// found under one name.
    const fn stored_as(self) -> (&'static str, Outcome) {
        use Outcome::{Failure, Success};

        match self {
            Self::SignIn => ("auth:sign_in", Success),
            Self::SignInFailed => ("auth:sign_in", Failure),
            Self::SignInLocked => ("auth:sign_in_locked", Failure),
            Self::SignOut => ("auth:sign_out", Success),
            Self::SecondFactorFailed => ("auth:second_factor", Failure),
            Self::SecondFactorLocked => ("auth:second_factor_locked", Failure),
            Self::Reauth => ("auth:reauth", Success),
            Self::ReauthFailed => ("auth:reauth", Failure),
            Self::ReauthLocked => ("auth:reauth_locked", Failure),
            Self::RefreshTokenReused => ("auth:refresh_token_reused", Failure),
            Self::AccountCreated => ("account:created", Success),
            Self::AccountDeleted => ("account:deleted", Success),
            Self::EmailChanged => ("account:email_changed", Success),
            Self::PasswordChanged => ("account:password_changed", Success),
            Self::PasswordSet => ("account:password_set", Success),
            Self::PasswordRemoved => ("account:password_removed", Success),
            Self::PasswordResetRequested => ("account:password_reset_requested", Success),
            Self::PasswordReset => ("account:password_reset", Success),
            Self::GoogleLinked => ("account:google_linked", Success),
            Self::GoogleUnlinked => ("account:google_unlinked", Success),
            Self::AppleLinked => ("account:apple_linked", Success),
            Self::AppleUnlinked => ("account:apple_unlinked", Success),
            Self::TwoFactorEnabled => ("mfa:enabled", Success),
            Self::TwoFactorDisabled => ("mfa:disabled", Success),
            Self::RecoveryCodesRegenerated => ("mfa:recovery_codes_regenerated", Success),
            Self::PasskeyAdded => ("passkey:added", Success),
            Self::PasskeyRemoved => ("passkey:removed", Success),
            Self::AgentConnected => ("agent:connected", Success),
            Self::AgentDisconnected => ("agent:disconnected", Success),
        }
    }

    pub const fn event_type(self) -> &'static str {
        self.stored_as().0
    }

    pub const fn outcome(self) -> Outcome {
        self.stored_as().1
    }
}

/// One entry for the security log, built up and then stored with
/// [`Self::record`]:
///
/// ```ignore
/// SecurityEvent::new(SecurityEventKind::PasskeyRemoved)
///     .user(user_id)
///     .actor(user_id)
///     .client(&client)
///     .metadata(json!({ "passkeyId": passkey_id }))
///     .record(&mut *tx)
///     .await?;
/// ```
///
/// Metadata names what was affected, never a secret: no password, code or
/// token goes into it.
#[must_use = "an event is only stored by `record`"]
#[derive(Debug)]
pub struct SecurityEvent<'a> {
    kind: SecurityEventKind,
    user_id: Option<Uuid>,
    actor_id: Option<Uuid>,
    client: Option<&'a ClientInfo>,
    metadata: Option<Value>,
}

impl<'a> SecurityEvent<'a> {
    pub const fn new(kind: SecurityEventKind) -> Self {
        Self {
            kind,
            user_id: None,
            actor_id: None,
            client: None,
            metadata: None,
        }
    }

    /// The account the event is about.
    pub const fn user(mut self, user_id: Uuid) -> Self {
        self.user_id = Some(user_id);
        self
    }

    /// The account that proved who it is and caused the event. Left out for
    /// attempts that proved nothing, such as a wrong password.
    pub const fn actor(mut self, actor_id: Uuid) -> Self {
        self.actor_id = Some(actor_id);
        self
    }

    pub const fn client(mut self, client: &'a ClientInfo) -> Self {
        self.client = Some(client);
        self
    }

    pub fn metadata(mut self, metadata: Value) -> Self {
        self.metadata = Some(metadata);
        self
    }

    pub async fn record<'e>(self, executor: impl PgExecutor<'e>) -> sqlx::Result<()> {
        sqlx::query!(
            r#"INSERT INTO security_events
                (event_type, outcome, user_id, actor_id, ip_address, user_agent, metadata)
               VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, '{}'::jsonb))"#,
            self.kind.event_type(),
            self.kind.outcome().as_str(),
            self.user_id,
            self.actor_id,
            self.client.and_then(|c| c.ip).map(IpNetwork::from),
            self.client.and_then(|c| c.user_agent.as_deref()),
            self.metadata,
        )
        .execute(executor)
        .await?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failures_share_the_type_of_their_success() {
        for (success, failure) in [
            (SecurityEventKind::SignIn, SecurityEventKind::SignInFailed),
            (SecurityEventKind::Reauth, SecurityEventKind::ReauthFailed),
        ] {
            assert_eq!(success.event_type(), failure.event_type());
            assert_eq!(success.outcome(), Outcome::Success);
            assert_eq!(failure.outcome(), Outcome::Failure);
        }
    }
}
