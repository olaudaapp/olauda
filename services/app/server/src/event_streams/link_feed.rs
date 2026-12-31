use crate::{
    common::link_token::LinkToken,
    error::{AppError, AppResult},
    group::{
        invite_token::InviteToken,
        join_requests::{JoinRequestsService, OpenJoinRequest, request_not_found},
        service::{GroupService, OpenInvite},
    },
    realtime::{
        event::{Audience, Event, GroupTopic, Notice},
        feed::Feed,
        permits::VisitorPermit,
    },
    shares::service::{OpenShare, SharesService, share_not_found},
    state::AppState,
};
use chrono::{DateTime, Utc};
use std::time::Duration;
use tokio::sync::broadcast::{Receiver, error::RecvError};
use uuid::Uuid;

/// How long changes gather before the link is read again. A whole class can
/// have the group's shared invite open, and each of them joining would
/// otherwise make every open page's stream read it.
const GATHER: Duration = Duration::from_secs(1);

/// A link people outside a group open, and what its page shows of the group.
pub trait LiveLink: Send + Sync + 'static {
    type Shown: PartialEq + Send + Sync + 'static;

    /// The parts of the group that may change what the link shows or end it.
    const TOPICS: &'static [GroupTopic];

    /// What the link shows, or `None` once it no longer opens.
    fn read(&self, state: &AppState)
    -> impl Future<Output = AppResult<Option<Self::Shown>>> + Send;

    fn group_id(shown: &Self::Shown) -> Uuid;
    fn expires_at(shown: &Self::Shown) -> DateTime<Utc>;

    /// The answer for a link that does not open.
    fn not_found() -> AppError;
}

/// An invite shows the group's name, picture and size, and ends when it is
/// revoked or used.
impl LiveLink for InviteToken {
    type Shown = OpenInvite;
    const TOPICS: &'static [GroupTopic] = &[GroupTopic::Members, GroupTopic::Settings];

    async fn read(&self, state: &AppState) -> AppResult<Option<OpenInvite>> {
        GroupService::from_state(state)
            .find_open_invite(self, None)
            .await
    }

    fn group_id(shown: &OpenInvite) -> Uuid {
        shown.group_id
    }

    fn expires_at(shown: &OpenInvite) -> DateTime<Utc> {
        shown.expires_at
    }

    fn not_found() -> AppError {
        AppError::InvalidInvite
    }
}

/// A share shows a task or note, and ends when someone stops sharing it or
/// whoever shared it may no longer do so.
pub struct ShareLink(pub LinkToken);

impl LiveLink for ShareLink {
    type Shown = OpenShare;
    const TOPICS: &'static [GroupTopic] = &[
        GroupTopic::Shares,
        GroupTopic::Tasks,
        GroupTopic::Notes,
        GroupTopic::Subjects,
        GroupTopic::Members,
        GroupTopic::Settings,
    ];

    async fn read(&self, state: &AppState) -> AppResult<Option<OpenShare>> {
        SharesService::from_state(state).find_open(&self.0).await
    }

    fn group_id(shown: &OpenShare) -> Uuid {
        shown.group_id
    }

    fn expires_at(shown: &OpenShare) -> DateTime<Utc> {
        shown.expires_at
    }

    fn not_found() -> AppError {
        share_not_found()
    }
}

/// A request to join shows the group and whether a member allowed it, which
/// creates an invite.
pub struct JoinRequestLink(pub LinkToken);

impl LiveLink for JoinRequestLink {
    type Shown = OpenJoinRequest;
    const TOPICS: &'static [GroupTopic] = &[GroupTopic::Members, GroupTopic::Settings];

    async fn read(&self, state: &AppState) -> AppResult<Option<OpenJoinRequest>> {
        JoinRequestsService::from_state(state)
            .find_open(&self.0)
            .await
    }

    fn group_id(shown: &OpenJoinRequest) -> Uuid {
        shown.group_id
    }

    fn expires_at(shown: &OpenJoinRequest) -> DateTime<Utc> {
        shown.expires_at
    }

    fn not_found() -> AppError {
        request_not_found()
    }
}

/// Tells whoever holds a link when what it shows changes or it stops opening.
///
/// Holding the link is what authorizes the stream, as it authorizes reading
/// it. The stream compares what the link shows itself and only speaks when
/// that changed, so the holder learns nothing about the group beyond it, not
/// even when its members' roles or its permissions change.
pub struct LinkFeed<L: LiveLink> {
    state: AppState,
    notices: Receiver<Notice>,
    link: L,
    shown: L::Shown,
    ended: bool,
    _permit: VisitorPermit,
}

impl<L: LiveLink> LinkFeed<L> {
    pub async fn open(state: AppState, link: L, permit: VisitorPermit) -> AppResult<Self> {
        // Subscribed first, so no change slips in while the link is read.
        let notices = state.realtime.subscribe();
        let shown = link.read(&state).await?.ok_or_else(L::not_found)?;

        Ok(Self {
            state,
            notices,
            link,
            shown,
            ended: false,
            _permit: permit,
        })
    }

    /// `Link` if it shows something else than before, after which a link that
    /// stopped opening ends the stream.
    async fn reread(&mut self) -> AppResult<Option<Event>> {
        match self.link.read(&self.state).await? {
            Some(current) if current == self.shown => Ok(None),
            Some(current) => {
                self.shown = current;
                Ok(Some(Event::Link))
            }
            None => {
                self.ended = true;
                Ok(Some(Event::Link))
            }
        }
    }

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

impl<L: LiveLink> Feed for LinkFeed<L> {
    async fn next(&mut self) -> Option<Event> {
        if self.ended {
            return None;
        }

        loop {
            let lifetime = (L::expires_at(&self.shown) - Utc::now())
                .to_std()
                .unwrap_or_default();
            let received = tokio::select! {
                () = self.state.realtime.closing() => return None,
                // Expiry is no change anyone publishes, so the stream keeps
                // the time itself.
                () = tokio::time::sleep(lifetime) => {
                    self.ended = true;
                    return Some(Event::Link);
                }
                received = self.notices.recv() => received,
            };

            // A resync, sent after the database connection came back, may
            // stand for a change to the link that was missed meanwhile.
            match received {
                Ok(notice)
                    if !matches!(notice.event(), Event::Resync)
                        && !concerns(L::group_id(&self.shown), L::TOPICS, notice) =>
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
                    tracing::error!("Ending a link's event stream: {err}");
                    return None;
                }
            }
        }
    }
}

/// Whether `notice` may change what a link shows of `topics` of `group_id`.
fn concerns(group_id: Uuid, topics: &[GroupTopic], notice: Notice) -> bool {
    notice.audience() == Audience::Members(group_id)
        && matches!(notice.event(), Event::Group { topic, .. } if topics.contains(&topic))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::realtime::event::AccountTopic;

    #[test]
    fn what_a_link_shows_changes_with_its_topics_of_its_group() {
        let group_id = Uuid::new_v4();
        let members = Notice::group(group_id, GroupTopic::Members);

        assert!(concerns(group_id, InviteToken::TOPICS, members));
        assert!(concerns(group_id, JoinRequestLink::TOPICS, members));
        assert!(concerns(
            group_id,
            ShareLink::TOPICS,
            Notice::group(group_id, GroupTopic::Shares)
        ));
    }

    #[test]
    fn other_groups_and_topics_leave_a_link_alone() {
        let group_id = Uuid::new_v4();

        for notice in [
            Notice::group(Uuid::new_v4(), GroupTopic::Members),
            Notice::group(group_id, GroupTopic::Tasks),
            Notice::member(Uuid::new_v4(), group_id, GroupTopic::Courses),
            Notice::account(Uuid::new_v4(), AccountTopic::Groups),
        ] {
            assert!(!concerns(group_id, InviteToken::TOPICS, notice));
        }
    }
}
