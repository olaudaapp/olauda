use super::extractors::TenantContext;
use crate::{common::permission::Permission, error::AppResult};
use uuid::Uuid;

/// What the caller may do to what members add to a group, its tasks and its
/// notes. Their own stay editable and deletable whatever the group's matrix
/// says; everyone else's depend on it. A muted member gets no actor at all, so
/// their own content is read-only too.
#[derive(Debug, Clone, Copy)]
pub struct ContentActor {
    pub user_id: Uuid,
    pub is_superadmin: bool,
    pub can_edit_others: bool,
    pub can_delete_others: bool,
    /// Whether the caller may add tasks to the group, as sharing a private one
    /// does.
    pub can_create_tasks: bool,
    /// Whether Google Gemini may process what the caller writes in the group, so
    /// a task they write is checked by it.
    pub ai_processing_allowed: bool,
}

impl ContentActor {
    pub fn from_context(tc: &TenantContext) -> AppResult<Self> {
        tc.ensure_not_muted()?;
        Ok(Self {
            user_id: tc.user.user_id,
            is_superadmin: tc.is_superadmin,
            can_edit_others: tc.can(Permission::EditOtherContent),
            can_delete_others: tc.can(Permission::DeleteOtherContent),
            can_create_tasks: tc.can(Permission::CreateItems),
            ai_processing_allowed: tc.ai_processing.is_allowed(),
        })
    }

    fn is(&self, user_id: Option<Uuid>) -> bool {
        user_id == Some(self.user_id)
    }

    pub fn may_edit_task(&self, creator: Option<Uuid>) -> bool {
        self.is(creator) || self.can_edit_others
    }

    /// Only the author may edit a note, so nobody rewrites another member's
    /// notes under their name. Moderators moderate notes by deleting them.
    pub fn may_edit_note(&self, creator: Option<Uuid>) -> bool {
        self.is(creator)
    }

    pub fn may_delete(&self, creator: Option<Uuid>) -> bool {
        self.is(creator) || self.can_delete_others
    }

    pub fn may_remove_attachment(&self, creator: Option<Uuid>, uploader: Option<Uuid>) -> bool {
        self.is(creator) || self.is(uploader) || self.can_delete_others
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(user_id: Uuid) -> ContentActor {
        ContentActor {
            user_id,
            is_superadmin: false,
            can_edit_others: false,
            can_delete_others: false,
            can_create_tasks: false,
            ai_processing_allowed: false,
        }
    }

    #[test]
    fn creator_keeps_control_without_any_permission() {
        let me = Uuid::new_v4();
        let actor = member(me);
        assert!(actor.may_edit_task(Some(me)));
        assert!(actor.may_edit_note(Some(me)));
        assert!(actor.may_delete(Some(me)));
        assert!(actor.may_remove_attachment(Some(me), Some(Uuid::new_v4())));
    }

    #[test]
    fn plain_member_cannot_touch_foreign_content() {
        let actor = member(Uuid::new_v4());
        let other = Some(Uuid::new_v4());
        assert!(!actor.may_edit_task(other));
        assert!(!actor.may_edit_note(other));
        assert!(!actor.may_delete(other));
        assert!(!actor.may_remove_attachment(other, other));
    }

    #[test]
    fn uploader_may_remove_own_attachment_on_foreign_content() {
        let me = Uuid::new_v4();
        let actor = member(me);
        assert!(actor.may_remove_attachment(Some(Uuid::new_v4()), Some(me)));
    }

    #[test]
    fn orphaned_content_belongs_to_nobody() {
        let actor = member(Uuid::new_v4());
        assert!(!actor.may_edit_task(None));
        assert!(!actor.may_edit_note(None));
        assert!(!actor.may_delete(None));
        assert!(!actor.may_remove_attachment(None, None));
    }

    #[test]
    fn permissions_open_foreign_content_independently() {
        let other = Some(Uuid::new_v4());
        let editor = ContentActor {
            can_edit_others: true,
            ..member(Uuid::new_v4())
        };
        assert!(editor.may_edit_task(other));
        assert!(!editor.may_edit_note(other));
        assert!(!editor.may_delete(other));
        assert!(!editor.may_remove_attachment(other, other));

        let deleter = ContentActor {
            can_delete_others: true,
            ..member(Uuid::new_v4())
        };
        assert!(!deleter.may_edit_task(other));
        assert!(!deleter.may_edit_note(other));
        assert!(deleter.may_delete(other));
        assert!(deleter.may_remove_attachment(other, other));
    }
}
