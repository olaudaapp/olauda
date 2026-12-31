use crate::realtime::{
    event::{Audience, Event, Notice},
    feed::Feed,
    hub::Hub,
    permits::VisitorPermit,
};
use tokio::sync::broadcast::{Receiver, error::RecvError};

/// What every visitor may learn, signed in or not: when the platform shuts
/// down or opens again, and when sign-ups pause or resume.
pub struct PublicFeed {
    hub: Hub,
    notices: Receiver<Notice>,
    _permit: VisitorPermit,
}

impl PublicFeed {
    pub fn new(hub: Hub, permit: VisitorPermit) -> Self {
        Self {
            notices: hub.subscribe(),
            hub,
            _permit: permit,
        }
    }
}

impl Feed for PublicFeed {
    async fn next(&mut self) -> Option<Event> {
        loop {
            let received = tokio::select! {
                () = self.hub.closing() => return None,
                received = self.notices.recv() => received,
            };

            match received {
                Ok(notice) if is_public(notice) => return Some(notice.event()),
                Ok(_) => {}
                Err(RecvError::Lagged(_)) => return Some(Event::Resync),
                Err(RecvError::Closed) => return None,
            }
        }
    }
}

fn is_public(notice: Notice) -> bool {
    notice.audience() == Audience::Everyone && notice.event().is_public()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::realtime::event::{AccountTopic, PlatformTopic};
    use uuid::Uuid;

    #[test]
    fn delivers_only_public_events_meant_for_everyone() {
        assert!(is_public(Notice::platform(PlatformTopic::Access)));
        assert!(!is_public(Notice::platform(
            PlatformTopic::SystemAnnouncements
        )));
        assert!(!is_public(Notice::platform_for(
            Uuid::new_v4(),
            PlatformTopic::Access
        )));
        assert!(!is_public(Notice::account(
            Uuid::new_v4(),
            AccountTopic::Security
        )));
    }
}
