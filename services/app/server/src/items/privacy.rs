//! Who sees a task: its group or, while it is private, only its author.

use crate::{
    error::{AppError, AppResult},
    realtime::event::{GroupTopic, Notice},
};
use sqlx::PgConnection;
use uuid::Uuid;

/// What an edit changes about who sees the task.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrivacyChange {
    None,
    /// The group gets to see it, and to them it is new.
    Shared,
    /// Its author takes it back. To the group it is as good as deleted.
    Hidden,
}

impl PrivacyChange {
    /// `private` is what the edit asks for, if anything; `visible_to` what is
    /// stored.
    pub const fn of(private: Option<bool>, visible_to: Option<Uuid>) -> Self {
        match (private, visible_to) {
            (Some(false), Some(_)) => Self::Shared,
            (Some(true), None) => Self::Hidden,
            _ => Self::None,
        }
    }

    /// What to announce once the edit is saved.
    pub fn notices(self, group_id: Uuid, visible_to: Option<Uuid>) -> Vec<Notice> {
        let topics = match self {
            Self::None => return vec![Notice::task(group_id, visible_to)],
            // Its author may have completed it before, which counts from now on.
            Self::Shared => [GroupTopic::Tasks, GroupTopic::TaskCompletions],
            // No link to it opens any more.
            Self::Hidden => [GroupTopic::Tasks, GroupTopic::Shares],
        };
        topics.map(|topic| Notice::group(group_id, topic)).to_vec()
    }
}

/// Refuses to hide a task that anyone but its author has added to. They could
/// no longer reach their own file, and what several wrote is the group's.
pub async fn ensure_only_theirs(
    conn: &mut PgConnection,
    item_id: Uuid,
    author: Uuid,
) -> AppResult<()> {
    let only_theirs = sqlx::query_scalar!(
        r#"SELECT EXISTS (
                   SELECT 1 FROM items
                   WHERE id = $1 AND visible_to IS NULL AND created_by = $2
                     AND COALESCE(editor_note, '') = ''
               )
               AND NOT EXISTS (
                   SELECT 1 FROM item_attachments
                   WHERE item_id = $1 AND created_by IS DISTINCT FROM $2
               )
               AND NOT EXISTS (
                   SELECT 1 FROM item_editors
                   WHERE item_id = $1 AND user_id IS DISTINCT FROM $2
               ) AS "only_theirs!""#,
        item_id,
        author
    )
    .fetch_one(conn)
    .await?;

    if !only_theirs {
        return Err(AppError::forbidden(
            "Others have added to this task, so it stays with the group.",
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_different_answer_changes_who_sees_the_task() {
        let author = Some(Uuid::new_v4());
        for (private, visible_to, expected) in [
            (None, None, PrivacyChange::None),
            (None, author, PrivacyChange::None),
            (Some(false), None, PrivacyChange::None),
            (Some(true), author, PrivacyChange::None),
            (Some(false), author, PrivacyChange::Shared),
            (Some(true), None, PrivacyChange::Hidden),
        ] {
            assert_eq!(PrivacyChange::of(private, visible_to), expected);
        }
    }

    #[test]
    fn the_group_hears_of_a_task_it_gains_or_loses() {
        let (group, author) = (Uuid::new_v4(), Uuid::new_v4());
        let tasks = Notice::group(group, GroupTopic::Tasks);

        assert!(PrivacyChange::Shared.notices(group, None).contains(&tasks));
        assert!(
            PrivacyChange::Hidden
                .notices(group, Some(author))
                .contains(&tasks)
        );
        assert_eq!(
            PrivacyChange::None.notices(group, Some(author)),
            [Notice::member(author, group, GroupTopic::Tasks)]
        );
    }
}
