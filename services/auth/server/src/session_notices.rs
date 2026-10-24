//! Tells the API about sessions that started or ended here, and about changes
//! of how an account signs in, so it ends its web sessions at once and open
//! screens (the security settings, a superadmin's view of the account) update
//! live. The database announces
//! every change after it commits (0003_session_notices.sql,
//! 0006_account_actions.sql); this
//! collects what arrives within a moment and sends it as one notice, signed
//! with this server's token key.

use crate::{
    common::tokens::{SessionChange, SessionNoticeClaims},
    state::AppState,
};
use serde::Deserialize;
use sqlx::postgres::PgListener;
use std::{collections::BTreeMap, time::Duration};
use uuid::Uuid;

const CHANNEL: &str = "session_changes";
/// A revocation of several sessions, such as after a password reset, arrives
/// as several notifications; they go to the API together.
const COLLECT_WINDOW: Duration = Duration::from_millis(200);
const RECONNECT_DELAY: Duration = Duration::from_secs(5);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Announcement {
    user_id: Uuid,
    /// Unset when how the account signs in changed, which ends no session.
    session_id: Option<Uuid>,
    ended: bool,
}

/// Runs for as long as the server does; does nothing without
/// `API_INTERNAL_URL`.
pub fn spawn(state: AppState) {
    let Some(api_url) = state.config.api_internal_url.clone() else {
        tracing::info!("API_INTERNAL_URL is not set; the API is not told about sessions.");
        return;
    };
    let url = format!("{api_url}/internal/auth-notices");

    tokio::spawn(async move {
        loop {
            if let Err(e) = forward(&state, &url).await {
                tracing::warn!("Session announcements interrupted: {e}");
            }
            tokio::time::sleep(RECONNECT_DELAY).await;
        }
    });
}

async fn forward(state: &AppState, url: &str) -> sqlx::Result<()> {
    let mut listener = PgListener::connect_with(&state.db).await?;
    listener.listen(CHANNEL).await?;

    loop {
        let first = listener.recv().await?;
        let mut announcements = vec![first.payload().to_owned()];
        let deadline = tokio::time::Instant::now() + COLLECT_WINDOW;
        while let Ok(next) = tokio::time::timeout_at(deadline, listener.recv()).await {
            announcements.push(next?.payload().to_owned());
        }

        let changes = changes_by_user(&announcements);
        if let Err(e) = send(state, url, changes).await {
            // The API still learns of an ended session when its refresh is
            // refused; screens catch up when they are opened again.
            tracing::warn!("Session notice not delivered to the API: {e}");
        }
    }
}

/// One change per account, naming every session of it that ended.
fn changes_by_user(payloads: &[String]) -> Vec<SessionChange> {
    let mut by_user: BTreeMap<Uuid, Vec<Uuid>> = BTreeMap::new();
    for payload in payloads {
        let Ok(announcement) = serde_json::from_str::<Announcement>(payload) else {
            tracing::warn!("Unreadable session announcement: {payload}");
            continue;
        };
        let ended = by_user.entry(announcement.user_id).or_default();
        if let Some(session_id) = announcement.session_id
            && announcement.ended
            && !ended.contains(&session_id)
        {
            ended.push(session_id);
        }
    }
    by_user
        .into_iter()
        .map(|(user_id, ended_sessions)| SessionChange {
            user_id,
            ended_sessions,
        })
        .collect()
}

async fn send(state: &AppState, url: &str, changes: Vec<SessionChange>) -> anyhow::Result<()> {
    let notice = SessionNoticeClaims::new(&state.config.issuer, &state.config.api_origin, changes)
        .sign(state.config.signing_keys.active())?;
    state
        .http
        .post(url)
        .bearer_auth(notice)
        .send()
        .await?
        .error_for_status()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn announcement(user: u128, session: u128, ended: bool) -> String {
        format!(
            r#"{{"userId":"{}","sessionId":"{}","ended":{ended}}}"#,
            Uuid::from_u128(user),
            Uuid::from_u128(session)
        )
    }

    #[test]
    fn announcements_merge_into_one_change_per_account() {
        let sign_in_change = format!(
            r#"{{"userId":"{}","sessionId":null,"ended":false}}"#,
            Uuid::from_u128(3)
        );
        let changes = changes_by_user(&[
            announcement(1, 10, true),
            announcement(2, 20, false),
            announcement(1, 11, true),
            announcement(1, 10, true),
            sign_in_change,
            "not json".to_owned(),
        ]);

        assert_eq!(
            changes,
            [
                SessionChange {
                    user_id: Uuid::from_u128(1),
                    ended_sessions: vec![Uuid::from_u128(10), Uuid::from_u128(11)],
                },
                SessionChange {
                    user_id: Uuid::from_u128(2),
                    ended_sessions: vec![],
                },
                SessionChange {
                    user_id: Uuid::from_u128(3),
                    ended_sessions: vec![],
                },
            ]
        );
    }
}
