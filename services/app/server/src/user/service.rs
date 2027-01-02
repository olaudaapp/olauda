use super::{
    dto::{
        DismissibleNotice, ItemIdsDto, PreferencesDto, UpdatePreferencesDto, VisibilityDto,
        VisibilityStatus,
    },
    user_agent::{BrowserKind, ClientPlatform, DeviceKind},
};
use crate::{
    activity_log::record_activity,
    assets::service::{AssetPurpose, claim},
    common::{names::DisplayName, wakeup::Wakeup},
    error::{AppError, AppResult},
    items::completions,
    realtime::event::{AccountTopic, GroupTopic, Notice, publish},
    schedule::past_courses::keep_past_courses,
    state::AppState,
};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

/// What a request changes about how others see the user; the rest stays.
pub struct ProfileChanges<'a> {
    pub name: Option<&'a DisplayName>,
    /// `Some(None)` removes the picture.
    pub avatar_id: Option<Option<Uuid>>,
}

impl ProfileChanges<'_> {
    /// What shows the change in each of the user's groups: tasks and notes
    /// say who added them, but only by name.
    const fn group_topics(&self) -> &'static [GroupTopic] {
        if self.name.is_some() {
            &[GroupTopic::Members, GroupTopic::Tasks, GroupTopic::Notes]
        } else {
            &[GroupTopic::Members]
        }
    }
}

/// Takes the picture from the user who has it and returns what to announce.
pub async fn remove_picture(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<Vec<Notice>> {
    let Some(user_id) = sqlx::query_scalar!(
        r#"UPDATE users SET avatar_id = NULL WHERE avatar_id = $1 RETURNING id"#,
        asset_id
    )
    .fetch_optional(&mut *conn)
    .await?
    else {
        return Ok(Vec::new());
    };

    let mut notices = vec![Notice::account(user_id, AccountTopic::Profile)];
    notices.extend(
        groups_of(conn, user_id)
            .await?
            .into_iter()
            .map(|group| Notice::group(group, GroupTopic::Members)),
    );
    Ok(notices)
}

async fn groups_of(conn: &mut PgConnection, user_id: Uuid) -> AppResult<Vec<Uuid>> {
    let groups = sqlx::query_scalar!(
        r#"SELECT tenant_id AS "tenant_id!" FROM user_roles
           WHERE user_id = $1 AND tenant_id IS NOT NULL"#,
        user_id
    )
    .fetch_all(conn)
    .await?;
    Ok(groups)
}

pub struct UserService {
    db: PgPool,
    asset_sweep: Wakeup,
}

impl UserService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            asset_sweep: state.asset_sweep.clone(),
        }
    }

    pub async fn update_profile(
        &self,
        user_id: Uuid,
        changes: ProfileChanges<'_>,
    ) -> AppResult<()> {
        let topics = changes.group_topics();
        let ProfileChanges { name, avatar_id } = changes;

        // One transaction, so a refused picture leaves the name unchanged too.
        let mut tx = self.db.begin().await?;

        // The previous picture is left to the asset sweep.
        if let Some(Some(avatar_id)) = avatar_id {
            claim(&mut tx, &[avatar_id], AssetPurpose::UserAvatar, user_id).await?;
        }

        let updated = sqlx::query!(
            r#"UPDATE users
               SET name = COALESCE($2, name),
                   avatar_id = CASE WHEN $3 THEN $4 ELSE avatar_id END
               WHERE id = $1"#,
            user_id,
            name.map(DisplayName::as_str),
            avatar_id.is_some(),
            avatar_id.flatten()
        )
        .execute(&mut *tx)
        .await?;
        if updated.rows_affected() == 0 {
            return Err(AppError::not_found("User not found"));
        }

        record_activity(
            &mut *tx,
            user_id,
            "profile:update",
            json!({ "name": name.map(DisplayName::as_str), "avatarId": avatar_id }),
        )
        .await?;

        let mut notices = vec![Notice::account(user_id, AccountTopic::Profile)];
        notices.extend(Notice::admin_memberships());
        for group in groups_of(&mut tx, user_id).await? {
            notices.extend(topics.iter().map(|&topic| Notice::group(group, topic)));
        }
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        if avatar_id.is_some() {
            self.asset_sweep.wake();
        }

        Ok(())
    }

    pub async fn update_personalization(
        &self,
        user_id: Uuid,
        tenant_id: Uuid,
        personalized: bool,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE user_roles SET personalized = $1
               WHERE user_id = $2 AND tenant_id = $3
               RETURNING personalized"#,
            personalized,
            user_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Membership not found"))?;

        record_activity(
            &mut *tx,
            user_id,
            "profile:personalization:update",
            json!({ "personalized": personalized, "groupId": tenant_id }),
        )
        .await?;

        publish(
            &mut *tx,
            [Notice::member(user_id, tenant_id, GroupTopic::Courses)],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn update_group_notifications(
        &self,
        user_id: Uuid,
        tenant_id: Uuid,
        notifications: bool,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE user_roles SET notifications = $1
               WHERE user_id = $2 AND tenant_id = $3
               RETURNING notifications"#,
            notifications,
            user_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Membership not found"))?;

        record_activity(
            &mut *tx,
            user_id,
            "profile:notifications:update",
            json!({ "notifications": notifications, "groupId": tenant_id }),
        )
        .await?;

        publish(&mut *tx, [Notice::account(user_id, AccountTopic::Groups)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Saves the settings named in `changes` and keeps every other one. A page's
    /// settings (`tasks`, `schedule`, ...) arrive one at a time, so they extend
    /// the stored ones instead of replacing them. Merging inside a single
    /// statement keeps two settings saved at once from overwriting each other.
    pub async fn update_preferences(
        &self,
        user_id: Uuid,
        changes: &UpdatePreferencesDto,
    ) -> AppResult<PreferencesDto> {
        let changes = json!(changes);
        let mut tx = self.db.begin().await?;

        let preferences = sqlx::query_scalar!(
            r#"UPDATE users u
               SET preferences = u.preferences || COALESCE((
                   SELECT jsonb_object_agg(
                       change.key,
                       CASE WHEN jsonb_typeof(change.value) = 'object'
                             AND jsonb_typeof(u.preferences -> change.key) = 'object'
                            THEN (u.preferences -> change.key) || change.value
                            ELSE change.value
                       END)
                   FROM jsonb_each($2::jsonb) AS change
               ), '{}'::jsonb)
               WHERE u.id = $1
               RETURNING u.preferences"#,
            user_id,
            changes
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("User not found"))?;

        record_activity(&mut *tx, user_id, "profile:preferences:update", changes).await?;
        publish(&mut *tx, [Notice::account(user_id, AccountTopic::Profile)]).await?;
        tx.commit().await?;

        Ok(PreferencesDto::from_stored(preferences))
    }

    pub async fn dismiss_notice(&self, user_id: Uuid, notice: DismissibleNotice) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // Appending inside a single statement keeps concurrent dismissals from
        // overwriting each other, and repeats neither duplicate the entry nor
        // log activity again.
        let dismissed = sqlx::query!(
            r#"UPDATE users
               SET preferences = jsonb_set(
                   preferences,
                   '{dismissedNotices}',
                   COALESCE(preferences->'dismissedNotices', '[]'::jsonb) || to_jsonb($2::text)
               )
               WHERE id = $1
                 AND NOT COALESCE(preferences->'dismissedNotices', '[]'::jsonb) ? $2"#,
            user_id,
            notice.as_str()
        )
        .execute(&mut *tx)
        .await?
        .rows_affected()
            > 0;

        if dismissed {
            record_activity(
                &mut *tx,
                user_id,
                "profile:notice:dismiss",
                json!({ "notice": notice.as_str() }),
            )
            .await?;
        }
        publish(&mut *tx, [Notice::account(user_id, AccountTopic::Profile)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn update_setup(
        &self,
        user_id: Uuid,
        tenant_id: Uuid,
        courses: Vec<(Uuid, Uuid)>,
    ) -> AppResult<()> {
        let (subject_ids, course_ids): (Vec<Uuid>, Vec<Uuid>) = courses.iter().copied().unzip();

        // A member takes one course per subject.
        let distinct_subjects: HashSet<Uuid> = subject_ids.iter().copied().collect();
        if distinct_subjects.len() != subject_ids.len() {
            return Err(AppError::bad_request("Invalid course selection."));
        }

        let mut tx = self.db.begin().await?;

        // Checked inside the transaction, which locks the courses, so none is
        // deleted between the check and the insert.
        if !courses.is_empty() {
            let valid_count = sqlx::query_scalar!(
                r#"SELECT COUNT(*) FROM (
                       SELECT c.id
                       FROM unnest($1::uuid[], $2::uuid[]) AS t(subject_id, course_id)
                       JOIN courses c ON c.id = t.course_id AND c.subject_id = t.subject_id
                       JOIN subjects s ON s.id = t.subject_id
                       WHERE s.tenant_id = $3
                       FOR SHARE OF c
                   ) AS valid"#,
                &subject_ids,
                &course_ids,
                tenant_id
            )
            .fetch_one(&mut *tx)
            .await?
            .unwrap_or(0);

            if valid_count != courses.len() as i64 {
                return Err(AppError::bad_request("Invalid course selection."));
            }
        }

        let taken: HashMap<Uuid, Uuid> = courses.iter().copied().collect();
        let stays_the_same = sqlx::query_scalar!(
            r#"SELECT done_course_setup AND taken_courses(user_id, tenant_id) = $3 AS "same!"
               FROM user_roles WHERE user_id = $1 AND tenant_id = $2"#,
            user_id,
            tenant_id,
            json!(taken)
        )
        .fetch_optional(&mut *tx)
        .await?;
        if stays_the_same == Some(false) {
            keep_past_courses(&mut tx, tenant_id, &[user_id]).await?;
        }

        sqlx::query!(
            r#"UPDATE user_roles SET done_course_setup = true
               WHERE user_id = $1 AND tenant_id = $2"#,
            user_id,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        drop_courses(&mut tx, user_id, tenant_id).await?;

        if !courses.is_empty() {
            sqlx::query!(
                r#"INSERT INTO user_courses (user_id, subject_id, course_id)
                   SELECT $1, t.subject_id, t.course_id
                   FROM unnest($2::uuid[], $3::uuid[]) AS t(subject_id, course_id)"#,
                user_id,
                &subject_ids,
                &course_ids
            )
            .execute(&mut *tx)
            .await?;
        }

        let courses_json: Vec<_> = courses
            .iter()
            .map(|(s, c)| json!({ "subjectId": s, "courseId": c }))
            .collect();

        record_activity(
            &mut *tx,
            user_id,
            "profile:setup:complete",
            json!({ "courses": courses_json }),
        )
        .await?;

        publish(
            &mut *tx,
            [Notice::member(user_id, tenant_id, GroupTopic::Courses)],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    /// Clears the member's courses in this group and asks for them again.
    pub async fn reset_setup(&self, user_id: Uuid, tenant_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        keep_past_courses(&mut tx, tenant_id, &[user_id]).await?;
        sqlx::query!(
            r#"UPDATE user_roles SET done_course_setup = false
               WHERE user_id = $1 AND tenant_id = $2"#,
            user_id,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        drop_courses(&mut tx, user_id, tenant_id).await?;

        publish(
            &mut *tx,
            [Notice::member(user_id, tenant_id, GroupTopic::Courses)],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn get_checks(&self, user_id: Uuid) -> AppResult<ItemIdsDto> {
        let item_ids = sqlx::query_scalar!(
            r#"SELECT item_id FROM keep_checked WHERE user_id = $1"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(ItemIdsDto { item_ids })
    }

    pub async fn get_pins(&self, user_id: Uuid) -> AppResult<ItemIdsDto> {
        let item_ids = sqlx::query_scalar!(
            r#"SELECT item_id FROM pinned_items WHERE user_id = $1"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(ItemIdsDto { item_ids })
    }

    pub async fn get_visibility(&self, user_id: Uuid) -> AppResult<VisibilityDto> {
        let rows = sqlx::query!(
            r#"SELECT item_id, status AS "status: VisibilityStatus"
               FROM user_item_visibility WHERE user_id = $1"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?;

        let mut visibility = VisibilityDto {
            archived: vec![],
            kept: vec![],
        };
        for row in rows {
            match row.status {
                Some(VisibilityStatus::Archived) => visibility.archived.push(row.item_id),
                Some(VisibilityStatus::Kept) => visibility.kept.push(row.item_id),
                None => {}
            }
        }

        Ok(visibility)
    }

    pub async fn set_visibility(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
        status: VisibilityStatus,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        ensure_item_visible(&mut tx, item_id, tenant_id, user_id).await?;

        // An upsert, so two tabs archiving at once still leave a single row.
        sqlx::query!(
            r#"INSERT INTO user_item_visibility (item_id, user_id, status) VALUES ($1, $2, $3)
               ON CONFLICT (item_id, user_id)
               DO UPDATE SET status = EXCLUDED.status, archived_at = now()"#,
            item_id,
            user_id,
            status as VisibilityStatus
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:visibility:set",
            json!({ "itemId": item_id, "status": status }),
        )
        .await?;

        publish(&mut *tx, [marks_changed(user_id, tenant_id)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn remove_visibility(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"DELETE FROM user_item_visibility WHERE item_id = $1 AND user_id = $2"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:visibility:remove",
            json!({ "itemId": item_id }),
        )
        .await?;

        publish(&mut *tx, [marks_changed(user_id, tenant_id)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn log_page_load(
        &self,
        user_id: Uuid,
        user_agent: &str,
        touch_screen: bool,
        platform: ClientPlatform,
    ) -> AppResult<()> {
        // Classified from the whole user agent, before it is cut short for storage.
        let device = DeviceKind::classify(user_agent, touch_screen);
        let browser = BrowserKind::classify(user_agent);
        // Byte slicing would panic on a multi-byte UTF-8 boundary.
        let ua: String = user_agent.chars().take(100).collect();
        record_activity(
            &self.db,
            user_id,
            "page:load",
            json!({ "userAgent": ua, "device": device, "browser": browser, "platform": platform }),
        )
        .await?;

        Ok(())
    }

    pub async fn check_item(&self, tenant_id: Uuid, item_id: Uuid, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        ensure_item_visible(&mut tx, item_id, tenant_id, user_id).await?;

        // An upsert, so checking from two tabs at once is not a conflict.
        sqlx::query!(
            r#"INSERT INTO keep_checked (item_id, user_id, checked_at) VALUES ($1, $2, now())
               ON CONFLICT (item_id, user_id) DO UPDATE SET checked_at = now()"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"DELETE FROM user_item_visibility WHERE item_id = $1 AND user_id = $2"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:check",
            json!({ "itemId": item_id }),
        )
        .await?;

        let notices = check_changed(&mut tx, user_id, tenant_id, item_id).await?;
        publish(&mut *tx, notices).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn uncheck_item(
        &self,
        tenant_id: Uuid,
        item_id: Uuid,
        user_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"DELETE FROM keep_checked WHERE item_id = $1 AND user_id = $2"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:uncheck",
            json!({ "itemId": item_id }),
        )
        .await?;

        let notices = check_changed(&mut tx, user_id, tenant_id, item_id).await?;
        publish(&mut *tx, notices).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn pin_item(&self, tenant_id: Uuid, item_id: Uuid, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        ensure_item_visible(&mut tx, item_id, tenant_id, user_id).await?;

        sqlx::query!(
            r#"INSERT INTO pinned_items (item_id, user_id, pinned_at) VALUES ($1, $2, now())
               ON CONFLICT (item_id, user_id) DO UPDATE SET pinned_at = now()"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(&mut *tx, user_id, "item:pin", json!({ "itemId": item_id })).await?;

        publish(&mut *tx, [marks_changed(user_id, tenant_id)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn unpin_item(&self, tenant_id: Uuid, item_id: Uuid, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"DELETE FROM pinned_items WHERE item_id = $1 AND user_id = $2"#,
            item_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        record_activity(
            &mut *tx,
            user_id,
            "item:unpin",
            json!({ "itemId": item_id }),
        )
        .await?;

        publish(&mut *tx, [marks_changed(user_id, tenant_id)]).await?;
        tx.commit().await?;

        Ok(())
    }
}

/// Whether the user allowed Google Gemini to process what they add, for
/// requests outside a group; a group's requests read it with their context.
pub async fn ai_processing_allowed(db: &PgPool, user_id: Uuid) -> AppResult<bool> {
    let allowed = sqlx::query_scalar!(
        r#"SELECT COALESCE((preferences->>'aiProcessing')::boolean, false) AS "allowed!"
           FROM users WHERE id = $1"#,
        user_id
    )
    .fetch_optional(db)
    .await?;

    Ok(allowed.unwrap_or(false))
}

/// Takes the user out of their courses in this group; those in other groups
/// stay untouched.
pub(crate) async fn drop_courses(
    conn: &mut PgConnection,
    user_id: Uuid,
    tenant_id: Uuid,
) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM user_courses
           WHERE user_id = $1
             AND subject_id IN (SELECT id FROM subjects WHERE tenant_id = $2)"#,
        user_id,
        tenant_id
    )
    .execute(conn)
    .await?;
    Ok(())
}

async fn ensure_item_visible(
    conn: &mut PgConnection,
    item_id: Uuid,
    tenant_id: Uuid,
    user_id: Uuid,
) -> AppResult<()> {
    sqlx::query_scalar!(
        r#"SELECT id FROM items
           WHERE id = $1 AND tenant_id = $2 AND (visible_to IS NULL OR visible_to = $3)"#,
        item_id,
        tenant_id,
        user_id
    )
    .fetch_optional(conn)
    .await?
    .ok_or_else(|| AppError::not_found("Item not found."))?;
    Ok(())
}

/// A member's checks, pins and archive change only what they see.
const fn marks_changed(user_id: Uuid, group_id: Uuid) -> Notice {
    Notice::member(user_id, group_id, GroupTopic::TaskMarks)
}

/// A check also counts towards how many completed the task. The group sees
/// that, unless it is too small to be told or the task is private.
async fn check_changed(
    conn: &mut PgConnection,
    user_id: Uuid,
    group_id: Uuid,
    item_id: Uuid,
) -> AppResult<Vec<Notice>> {
    let mut notices = vec![marks_changed(user_id, group_id)];
    if completions::are_shown_of(conn, group_id, item_id).await? {
        notices.push(Notice::group(group_id, GroupTopic::TaskCompletions));
    }
    Ok(notices)
}
