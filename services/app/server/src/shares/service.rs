use super::{
    content,
    dto::{ShareDto, ShareListDto, SharedContentDto},
};
use crate::{
    common::{
        cloudinary::{Cloudinary, Delivery},
        link_preview::LinkPreview,
        link_token::LinkToken,
        locale::Locale,
        permission::{GroupPermissions, Permission, Standing},
        role::Role,
    },
    error::{AppError, AppResult},
    realtime::event::{GroupTopic, Notice, publish},
    schedule::subject_names::SubjectNames,
    state::AppState,
};
use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use sqlx::PgPool;
use uuid::Uuid;

const SHARE_TTL: TimeDelta = TimeDelta::days(7);

/// What was shared.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShareTarget {
    Task(Uuid),
    Note(Uuid),
}

impl ShareTarget {
    pub const fn task_id(self) -> Option<Uuid> {
        match self {
            Self::Task(id) => Some(id),
            Self::Note(_) => None,
        }
    }

    pub const fn note_id(self) -> Option<Uuid> {
        match self {
            Self::Task(_) => None,
            Self::Note(id) => Some(id),
        }
    }
}

/// A share link that still opens, with what it shows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenShare {
    pub group_id: Uuid,
    pub group_name: String,
    pub avatar_public_id: Option<String>,
    pub target: ShareTarget,
    pub content: SharedContentDto,
    /// The language of whoever shared it.
    pub locale: Locale,
    pub expires_at: DateTime<Utc>,
}

pub struct SharesService {
    db: PgPool,
    cloudinary: Cloudinary,
}

impl SharesService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
        }
    }

    pub async fn create(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        target: ShareTarget,
        token: &LinkToken,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let created = sqlx::query!(
            r#"INSERT INTO share_links
                   (token_hash, tenant_id, item_id, note_id, created_by, expires_at)
               SELECT $1, $2, $3, $4, $5, $6
               WHERE EXISTS (
                         SELECT 1 FROM items
                         WHERE id = $3 AND tenant_id = $2 AND visible_to IS NULL
                     )
                  OR EXISTS (SELECT 1 FROM notes WHERE id = $4 AND tenant_id = $2)
               ON CONFLICT (token_hash) DO NOTHING"#,
            token.digest(),
            tenant_id,
            target.task_id(),
            target.note_id(),
            user_id,
            Utc::now() + SHARE_TTL
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if created == 0 {
            return Err(AppError::not_found("There is nothing to share here."));
        }

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Shares)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Takes back a link the member just made, because they closed the share
    /// sheet without sending it to anyone.
    pub async fn withdraw(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        token: &LinkToken,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        sqlx::query!(
            r#"DELETE FROM share_links
               WHERE token_hash = $1 AND tenant_id = $2 AND created_by = $3"#,
            token.digest(),
            tenant_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Shares)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// `may_end_all` is for those who could delete the content altogether.
    pub async fn list_endable(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        may_end_all: bool,
    ) -> AppResult<ShareListDto> {
        let shared = sqlx::query!(
            r#"SELECT DISTINCT sl.item_id, sl.note_id
               FROM share_links sl
               LEFT JOIN items i ON i.id = sl.item_id
               LEFT JOIN notes n ON n.id = sl.note_id
               WHERE sl.tenant_id = $1 AND sl.expires_at > now()
                 AND ($3 OR $2 IN (sl.created_by, i.created_by, n.created_by))"#,
            tenant_id,
            user_id,
            may_end_all
        )
        .fetch_all(&self.db)
        .await?;

        Ok(ShareListDto {
            task_ids: shared.iter().filter_map(|row| row.item_id).collect(),
            note_ids: shared.iter().filter_map(|row| row.note_id).collect(),
        })
    }

    /// Ends the links to `target` that [`Self::list_endable`] lists it for.
    pub async fn end(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        may_end_all: bool,
        target: ShareTarget,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        sqlx::query!(
            r#"DELETE FROM share_links sl
               WHERE sl.tenant_id = $1 AND (sl.item_id = $4 OR sl.note_id = $5)
                 AND ($3 OR $2 IN (
                     sl.created_by,
                     (SELECT created_by FROM items WHERE id = sl.item_id),
                     (SELECT created_by FROM notes WHERE id = sl.note_id)
                 ))"#,
            tenant_id,
            user_id,
            may_end_all,
            target.task_id(),
            target.note_id()
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Shares)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The share behind `token` while it still opens. Every reader of a share
    /// goes through here, so its page, its preview and its event stream agree
    /// on when it ends: once it expired, and as soon as whoever shared it
    /// left the group, was muted or may no longer share.
    pub async fn find_open(&self, token: &LinkToken) -> AppResult<Option<OpenShare>> {
        let row = sqlx::query!(
            r#"SELECT sl.tenant_id, sl.item_id, sl.note_id, sl.expires_at,
                      g.name AS group_name, g.permissions,
                      avatar.public_id AS "avatar_public_id?",
                      sharer.preferences->>'language' AS language,
                      g.owner_id = sl.created_by AS "sharer_is_owner!",
                      (SELECT r.name FROM user_roles ur
                       JOIN roles r ON r.id = ur.role_id
                       WHERE ur.user_id = sl.created_by AND ur.tenant_id = g.id) AS sharer_role,
                      EXISTS (
                          SELECT 1 FROM user_roles
                          WHERE user_id = sl.created_by AND tenant_id IS NULL AND role_id = $2
                      ) AS "sharer_is_superadmin!",
                      EXISTS (
                          SELECT 1 FROM group_mutes
                          WHERE tenant_id = g.id AND user_id = sl.created_by
                      ) AS "sharer_is_muted!"
               FROM share_links sl
               JOIN groups g ON g.id = sl.tenant_id
               JOIN users sharer ON sharer.id = sl.created_by
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               WHERE sl.token_hash = $1 AND sl.expires_at > now() AND g.banned_at IS NULL
                 AND NOT EXISTS (SELECT 1 FROM banned_users WHERE user_id = sl.created_by)"#,
            token.digest(),
            Role::Superadmin.db_id_i32()
        )
        .fetch_optional(&self.db)
        .await?;
        let Some(row) = row else { return Ok(None) };

        let role = match (row.sharer_is_superadmin, row.sharer_role.as_deref()) {
            (true, _) => Role::Superadmin,
            (false, Some(role)) => Role::from_str_or_user(role),
            (false, None) => return Ok(None),
        };
        let standing = Standing::resolve(
            role,
            row.sharer_is_owner || row.sharer_is_superadmin,
            row.sharer_is_muted,
        );
        let may_share = GroupPermissions::from_json_with_defaults(&row.permissions)
            .allows(standing, Permission::ShareOutside);
        let target = row
            .item_id
            .map(ShareTarget::Task)
            .or(row.note_id.map(ShareTarget::Note));
        let Some(target) = target.filter(|_| may_share) else {
            return Ok(None);
        };

        // Gone if it was deleted in between.
        let Some(content) = content::load(&self.db, target).await? else {
            return Ok(None);
        };

        Ok(Some(OpenShare {
            group_id: row.tenant_id,
            group_name: row.group_name,
            avatar_public_id: row.avatar_public_id,
            target,
            content,
            locale: Locale::from_stored(row.language.as_deref()),
            expires_at: row.expires_at,
        }))
    }

    pub async fn require_open(&self, token: &LinkToken) -> AppResult<OpenShare> {
        self.find_open(token).await?.ok_or_else(share_not_found)
    }

    pub async fn get(&self, token: &LinkToken) -> AppResult<ShareDto> {
        let share = self.require_open(token).await?;

        Ok(ShareDto {
            group_name: share.group_name,
            avatar_url: share
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
            content: share.content,
        })
    }

    pub async fn link_preview(&self, token: &LinkToken) -> AppResult<LinkPreview> {
        let share = self.require_open(token).await?;
        let due_day = match share.target.task_id() {
            Some(task_id) => {
                sqlx::query_scalar!(
                    r#"SELECT (i.due_date AT TIME ZONE g.time_zone)::date AS "due_day!"
                       FROM items i
                       JOIN groups g ON g.id = i.tenant_id
                       WHERE i.id = $1"#,
                    task_id
                )
                .fetch_optional(&self.db)
                .await?
            }
            None => None,
        };
        let (title, description) = summary(share.content, due_day, share.locale);

        Ok(LinkPreview {
            title,
            description,
            picture_url: share
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::LinkPreview)),
        })
    }
}

/// A malformed token gets the same answer as an unknown one.
pub fn share_not_found() -> AppError {
    AppError::not_found("Nothing is shared under this link.")
}

/// Says in the chat what was shared, a task also with the day it is due. No
/// more than that: many messengers fetch and store it on their own servers.
fn summary(
    content: SharedContentDto,
    due_day: Option<NaiveDate>,
    locale: Locale,
) -> (String, String) {
    let (title, subject) = match content {
        SharedContentDto::Task(task) => (task.title, task.subject_name),
        SharedContentDto::Note(note) => (note.title, note.subject_name),
    };
    let subject = SubjectNames::new(locale).subject(&subject);
    let description = match due_day {
        Some(day) => format!("{subject}, {}", locale.long_date(day)),
        None => subject,
    };
    (title, description)
}

#[cfg(test)]
mod tests {
    use super::{super::dto::SharedNoteDto, *};

    fn note() -> SharedContentDto {
        SharedContentDto::Note(SharedNoteDto {
            title: "Parabolas".to_owned(),
            subject_name: "math".to_owned(),
            content: "The vertex form".to_owned(),
            file_count: 2,
        })
    }

    #[test]
    fn the_preview_says_the_subject_but_not_the_text() {
        assert_eq!(
            summary(note(), None, Locale::De),
            ("Parabolas".to_owned(), "Mathe".to_owned())
        );
    }

    #[test]
    fn the_preview_of_something_due_says_when() {
        let (_, description) = summary(note(), NaiveDate::from_ymd_opt(2027, 1, 7), Locale::En);
        assert_eq!(description, "Math, Thursday, January 7");
    }
}
