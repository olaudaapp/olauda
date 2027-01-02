use serde::{Deserialize, Serialize};
use sqlx::PgExecutor;
use utoipa::ToSchema;
use uuid::Uuid;

/// The channel every instance listens on.
pub const CHANNEL: &str = "realtime";

/// What changed. Events carry no content: a client reloads what shows the
/// change through the regular endpoints, which authorize every read, so an
/// event can never reveal more than its recipient may see anyway.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "scope", rename_all = "camelCase")]
pub enum Event {
    #[serde(rename_all = "camelCase")]
    Group {
        group_id: Uuid,
        topic: GroupTopic,
    },
    Account {
        topic: AccountTopic,
    },
    Platform {
        topic: PlatformTopic,
    },
    Admin {
        topic: AdminTopic,
    },
    /// One account's part of the superadmin area, so a change to it reloads
    /// only that account's page.
    #[serde(rename_all = "camelCase")]
    AdminUser {
        user_id: Uuid,
        topic: AdminUserTopic,
    },
    /// The link a stream follows shows something else now, or no longer
    /// opens. Installed apps know it by the name it had when only invites had
    /// a stream.
    #[serde(rename = "invite")]
    Link,
    /// Events may have been missed, so everything shown has to be reloaded.
    Resync,
}

impl Event {
    /// Whether the event may reach visitors without a session. Everything
    /// else stays with signed-in users, even when it concerns all of them.
    pub const fn is_public(self) -> bool {
        matches!(
            self,
            Self::Platform {
                topic: PlatformTopic::Access
            } | Self::Resync
        )
    }
}

/// A part of one group.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum GroupTopic {
    Tasks,
    Notes,
    Announcements,
    Schedule,
    /// Subjects and their courses.
    Subjects,
    /// Who belongs to the group, with their names, pictures, roles, mutes,
    /// bans and invites.
    Members,
    /// The group's name, picture, permissions and other settings.
    Settings,
    /// The recipient's own checks, pins and archive of the group's tasks.
    TaskMarks,
    /// How many members completed each task.
    TaskCompletions,
    /// The recipient's own course selection and course filter in the group.
    Courses,
    /// Answers to what home suggests, such as whether a lesson gave
    /// homework.
    Suggestions,
    /// The recipient's own calendar feed of the group's schedule.
    CalendarFeed,
    /// Which tasks and notes a link shows to people outside the group.
    Shares,
}

/// A part of the recipient's own account.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AccountTopic {
    /// The groups the user belongs to, or their standing in one of them.
    Groups,
    /// Name, picture, preferences, dismissed notices and what suggestions
    /// learned about the user.
    Profile,
    /// Sign-in methods, passkeys, two-factor authentication and sessions.
    Security,
}

/// Something every user sees.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum PlatformTopic {
    SystemAnnouncements,
    /// Shutdown and paused sign-ups.
    Access,
}

/// A part of the superadmin area.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AdminTopic {
    /// Reported content waiting for a decision.
    Reports,
    /// Accounts: bans, unbans, recovery, deletion and their memberships.
    Users,
    /// Groups: bans, deletion and their members.
    Groups,
    /// Networks blocked from signing in and up.
    NetworkBlocks,
}

/// A part of one account in the superadmin area.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AdminUserTopic {
    /// The devices the account is signed in on: sign-ins, refreshes and
    /// sign-outs.
    Sessions,
}

/// Who an event is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "to", content = "id", rename_all = "camelCase")]
pub enum Audience {
    Members(Uuid),
    User(Uuid),
    Everyone,
    Superadmins,
}

/// An event together with its audience. The constructors keep the two
/// consistent: a group's event goes to its members, an account's to its
/// owner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Notice {
    audience: Audience,
    event: Event,
}

impl Notice {
    /// A change to what every member of the group sees.
    pub const fn group(group_id: Uuid, topic: GroupTopic) -> Self {
        Self {
            audience: Audience::Members(group_id),
            event: Event::Group { group_id, topic },
        }
    }

    /// A change to the group that only one member sees, such as their marks.
    pub const fn member(user_id: Uuid, group_id: Uuid, topic: GroupTopic) -> Self {
        Self {
            audience: Audience::User(user_id),
            event: Event::Group { group_id, topic },
        }
    }

    /// A change to a task, which a private one's only reader hears of alone.
    pub const fn task(group_id: Uuid, visible_to: Option<Uuid>) -> Self {
        match visible_to {
            Some(author) => Self::member(author, group_id, GroupTopic::Tasks),
            None => Self::group(group_id, GroupTopic::Tasks),
        }
    }

    pub const fn account(user_id: Uuid, topic: AccountTopic) -> Self {
        Self {
            audience: Audience::User(user_id),
            event: Event::Account { topic },
        }
    }

    pub const fn platform(topic: PlatformTopic) -> Self {
        Self {
            audience: Audience::Everyone,
            event: Event::Platform { topic },
        }
    }

    /// A change to what everyone sees that only one user made, such as
    /// reading a system announcement.
    pub const fn platform_for(user_id: Uuid, topic: PlatformTopic) -> Self {
        Self {
            audience: Audience::User(user_id),
            event: Event::Platform { topic },
        }
    }

    /// A change to the superadmin area, which only superadmins see.
    pub const fn admin(topic: AdminTopic) -> Self {
        Self {
            audience: Audience::Superadmins,
            event: Event::Admin { topic },
        }
    }

    /// A change to one account that only its page in the superadmin area
    /// shows.
    pub const fn admin_user(user_id: Uuid, topic: AdminUserTopic) -> Self {
        Self {
            audience: Audience::Superadmins,
            event: Event::AdminUser { user_id, topic },
        }
    }

    /// A change to which groups an account belongs to, or who belongs to a
    /// group: the superadmin area lists both.
    pub const fn admin_memberships() -> [Self; 2] {
        [
            Self::admin(AdminTopic::Users),
            Self::admin(AdminTopic::Groups),
        ]
    }

    /// A change to who belongs to the group or how, which also changes what the
    /// affected member sees of it.
    pub const fn membership(group_id: Uuid, member: Uuid) -> [Self; 4] {
        let [admin_users, admin_groups] = Self::admin_memberships();
        [
            Self::group(group_id, GroupTopic::Members),
            Self::account(member, AccountTopic::Groups),
            admin_users,
            admin_groups,
        ]
    }

    /// Tells every stream that notices may have been lost.
    pub(super) const fn resync() -> Self {
        Self {
            audience: Audience::Everyone,
            event: Event::Resync,
        }
    }

    pub const fn audience(&self) -> Audience {
        self.audience
    }

    pub const fn event(&self) -> Event {
        self.event
    }
}

/// Sends `notices` once the surrounding transaction commits, or at once
/// outside of one. A rolled-back change is never announced.
pub async fn publish<'e>(
    db: impl PgExecutor<'e>,
    notices: impl IntoIterator<Item = Notice>,
) -> Result<(), sqlx::Error> {
    let payloads = notices
        .into_iter()
        .map(|notice| serde_json::to_string(&notice))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| sqlx::Error::Encode(err.into()))?;

    if payloads.is_empty() {
        return Ok(());
    }

    sqlx::query!(
        r#"SELECT count(pg_notify($1, payload)) AS "sent!" FROM unnest($2::text[]) AS payload"#,
        CHANNEL,
        &payloads
    )
    .fetch_one(db)
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn group_notices_reach_the_members() {
        let group_id = Uuid::new_v4();
        let notice = Notice::group(group_id, GroupTopic::Tasks);

        assert_eq!(notice.audience(), Audience::Members(group_id));
        assert_eq!(
            notice.event(),
            Event::Group {
                group_id,
                topic: GroupTopic::Tasks
            }
        );
    }

    #[test]
    fn only_its_author_hears_of_a_private_task() {
        let (group_id, author) = (Uuid::new_v4(), Uuid::new_v4());

        assert_eq!(
            Notice::task(group_id, None),
            Notice::group(group_id, GroupTopic::Tasks)
        );
        assert_eq!(
            Notice::task(group_id, Some(author)),
            Notice::member(author, group_id, GroupTopic::Tasks)
        );
    }

    #[test]
    fn admin_notices_reach_the_superadmins() {
        let notice = Notice::admin(AdminTopic::Reports);

        assert_eq!(notice.audience(), Audience::Superadmins);
        assert_eq!(
            notice.event(),
            Event::Admin {
                topic: AdminTopic::Reports
            }
        );
    }

    #[test]
    fn account_admin_notices_reach_the_superadmins() {
        let user_id = Uuid::new_v4();
        let notice = Notice::admin_user(user_id, AdminUserTopic::Sessions);

        assert_eq!(notice.audience(), Audience::Superadmins);
        assert_eq!(
            notice.event(),
            Event::AdminUser {
                user_id,
                topic: AdminUserTopic::Sessions
            }
        );
    }

    #[test]
    fn membership_changes_reach_both_admin_lists() {
        assert_eq!(
            Notice::admin_memberships().map(|notice| notice.event()),
            [
                Event::Admin {
                    topic: AdminTopic::Users
                },
                Event::Admin {
                    topic: AdminTopic::Groups
                },
            ]
        );
    }

    #[test]
    fn every_membership_change_reaches_the_member_and_the_admin_area() {
        let (group_id, member) = (Uuid::new_v4(), Uuid::new_v4());
        let notices = Notice::membership(group_id, member);

        assert!(notices.contains(&Notice::group(group_id, GroupTopic::Members)));
        assert!(notices.contains(&Notice::account(member, AccountTopic::Groups)));
        assert!(notices.contains(&Notice::admin(AdminTopic::Users)));
        assert!(notices.contains(&Notice::admin(AdminTopic::Groups)));
    }

    #[test]
    fn personal_group_notices_reach_only_the_member() {
        let (user_id, group_id) = (Uuid::new_v4(), Uuid::new_v4());
        let notice = Notice::member(user_id, group_id, GroupTopic::TaskMarks);

        assert_eq!(notice.audience(), Audience::User(user_id));
    }

    #[test]
    fn events_serialize_for_clients() {
        let group_id = Uuid::nil();
        let json = serde_json::to_value(Event::Group {
            group_id,
            topic: GroupTopic::TaskMarks,
        })
        .unwrap();

        assert_eq!(
            json,
            serde_json::json!({ "scope": "group", "groupId": group_id, "topic": "taskMarks" })
        );
        assert_eq!(
            serde_json::to_value(Event::Admin {
                topic: AdminTopic::Users
            })
            .unwrap(),
            serde_json::json!({ "scope": "admin", "topic": "users" })
        );
        assert_eq!(
            serde_json::to_value(Event::Link).unwrap(),
            serde_json::json!({ "scope": "invite" })
        );
        assert_eq!(
            serde_json::to_value(Event::Resync).unwrap(),
            serde_json::json!({ "scope": "resync" })
        );
    }

    #[test]
    fn only_access_and_resync_reach_visitors_without_a_session() {
        assert!(
            Event::Platform {
                topic: PlatformTopic::Access
            }
            .is_public()
        );
        assert!(Event::Resync.is_public());
        assert!(
            !Event::Platform {
                topic: PlatformTopic::SystemAnnouncements
            }
            .is_public()
        );
        assert!(
            !Event::Admin {
                topic: AdminTopic::Reports
            }
            .is_public()
        );
    }

    #[test]
    fn notices_survive_the_round_trip_through_postgres() {
        let notice = Notice::account(Uuid::new_v4(), AccountTopic::Groups);
        let payload = serde_json::to_string(&notice).unwrap();

        assert_eq!(serde_json::from_str::<Notice>(&payload).unwrap(), notice);
    }
}
