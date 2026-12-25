use super::{
    event::{Audience, Event, GroupTopic, Notice},
    feed::Feed,
    permits::VisitorPermit,
};
use crate::{
    error::{AppError, AppResult},
    group::{
        invite_token::InviteToken,
        service::{GroupService, OpenInvite},
    },
    state::AppState,
};
use chrono::Utc;
use std::time::Duration;
use tokio::{
    sync::broadcast::{Receiver, error::RecvError},
    time::Instant,
};
use uuid::Uuid;

/// How long changes gather before the preview is read again. A whole class can
/// have the group's shared link open, and each of them joining would otherwise
/// make every open page's stream read the preview.
const GATHER: Duration = Duration::from_secs(1);

/// Tells whoever holds an invite link when its preview changes or the link
/// stops opening. The preview shows the group's name, picture and size, and
/// a link stops opening when it is revoked, used, expired, or its group is
/// banned or deleted: every one of these sends the group's `Members` or
/// `Settings` notice, or is the link's own expiry.
///
/// Holding the link is what authorizes the stream, as it authorizes the
/// preview. The stream compares the preview itself and only speaks when it
/// changed, so the holder learns nothing about the group beyond it, not even
/// when its members' roles or its permissions change.
pub struct InviteFeed {
    state: AppState,
    notices: Receiver<Notice>,
    token: InviteToken,
    shown: OpenInvite,
    expires: Instant,
    ended: bool,
    _permit: VisitorPermit,
}

impl InviteFeed {
    pub async fn open(
        state: AppState,
        token: InviteToken,
        permit: VisitorPermit,
    ) -> AppResult<Self> {
        // Subscribed first, so no change slips in while the invite is read.
        let notices = state.realtime.subscribe();
        let shown = GroupService::from_state(&state)
            .find_open_invite(&token, None)
            .await?
            .ok_or(AppError::InvalidInvite)?;
        let lifetime = (shown.expires_at - Utc::now()).to_std().unwrap_or_default();

        Ok(Self {
            state,
            notices,
            token,
            shown,
            expires: Instant::now() + lifetime,
            ended: false,
            _permit: permit,
        })
    }

    /// `Invite` if the preview differs from the one shown, after which a
    /// link that stopped opening ends the stream.
    async fn reread(&mut self) -> AppResult<Option<Event>> {
        let current = GroupService::from_state(&self.state)
            .find_open_invite(&self.token, None)
            .await?;

        match current {
            Some(invite) if invite == self.shown => Ok(None),
            Some(invite) => {
                self.shown = invite;
                Ok(Some(Event::Invite))
            }
            None => {
                self.ended = true;
                Ok(Some(Event::Invite))
            }
        }
    }
}

impl InviteFeed {
    /// Waits for the changes that follow the one just received, so a single
    /// read covers them all.
    async fn gather_notices(&mut self) {
        tokio::select! {
            () = self.state.realtime.closing() => {}
            () = tokio::time::sleep(GATHER) => {}
        }
        self.notices = self.notices.resubscribe();
    }
}

impl Feed for InviteFeed {
    async fn next(&mut self) -> Option<Event> {
        if self.ended {
            return None;
        }

        loop {
            let received = tokio::select! {
                () = self.state.realtime.closing() => return None,
                // Expiry is no change anyone publishes, so the stream keeps
                // the time itself.
                () = tokio::time::sleep_until(self.expires) => {
                    self.ended = true;
                    return Some(Event::Invite);
                }
                received = self.notices.recv() => received,
            };

            // A resync, sent after the database connection came back, may
            // stand for a change to the preview that was missed meanwhile.
            match received {
                Ok(notice)
                    if !matches!(notice.event(), Event::Resync)
                        && !concerns_preview(self.shown.group_id, notice) =>
                {
                    continue;
                }
                Ok(_) | Err(RecvError::Lagged(_)) => {}
                Err(RecvError::Closed) => return None,
            }

            self.gather_notices().await;
            match self.reread().await {
                Ok(Some(event)) => return Some(event),
                Ok(None) => {}
                Err(err) => {
                    tracing::error!("Ending an invite's event stream: {err}");
                    return None;
                }
            }
        }
    }
}

/// Whether `notice` may change what an invite to `group_id` shows.
fn concerns_preview(group_id: Uuid, notice: Notice) -> bool {
    notice.audience() == Audience::Members(group_id)
        && matches!(
            notice.event(),
            Event::Group {
                topic: GroupTopic::Members | GroupTopic::Settings,
                ..
            }
        )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::realtime::event::AccountTopic;

    #[test]
    fn the_groups_members_and_settings_may_change_the_preview() {
        let group_id = Uuid::new_v4();

        assert!(concerns_preview(
            group_id,
            Notice::group(group_id, GroupTopic::Members)
        ));
        assert!(concerns_preview(
            group_id,
            Notice::group(group_id, GroupTopic::Settings)
        ));
    }

    #[test]
    fn other_groups_and_topics_leave_the_preview_alone() {
        let group_id = Uuid::new_v4();

        assert!(!concerns_preview(
            group_id,
            Notice::group(Uuid::new_v4(), GroupTopic::Members)
        ));
        assert!(!concerns_preview(
            group_id,
            Notice::group(group_id, GroupTopic::Tasks)
        ));
        assert!(!concerns_preview(
            group_id,
            Notice::member(Uuid::new_v4(), group_id, GroupTopic::Courses)
        ));
        assert!(!concerns_preview(
            group_id,
            Notice::account(Uuid::new_v4(), AccountTopic::Groups)
        ));
    }
}
