use super::schedule::{LeavingLessons, change_school_days, remove_lessons_from_today};
use crate::{
    assets::service::{AssetPurpose, claim},
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        group_type::{CourseType, GroupType, SubjectCategory, resolve_course_type},
        kept_days::KeptDays,
        names::DisplayName,
        open_holidays::HolidayRegion,
        permission::{GroupPermissions, Permission},
        role::{MemberRole, Role},
        school_week::SchoolDays,
        wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    group::{
        dto::{BannedMemberDto, GroupInviteDto},
        invite_token::InviteToken,
        member_policy::{self, Actor, Caller, Target},
        service::{INVITE_TTL, lock_group_owner, role_from_db},
    },
    holidays::dto::HolidayRegionDto,
    realtime::event::{AccountTopic, AdminTopic, GroupTopic, Notice, publish},
    schedule::{
        dto::{CourseDto, SubjectDto},
        past_courses::keep_past_courses,
    },
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::json;
use sqlx::{PgConnection, PgExecutor, PgPool};
use std::collections::BTreeMap;
use uuid::Uuid;

const SUBJECT_NAME_TAKEN: &str = "A subject with this name already exists.";
const COURSE_NAME_TAKEN: &str = "A course with this name already exists.";

/// How many people a group's shared invite admits: room for a class, or for a
/// whole year in the upper school, while a link that leaks still runs out.
const fn shared_invite_capacity(group_type: GroupType) -> i32 {
    match group_type {
        GroupType::Regular => 50,
        GroupType::Abitur => 250,
    }
}

struct Invite {
    id: Uuid,
    token: String,
    created_by: Option<Uuid>,
    created_by_name: Option<String>,
    created_by_avatar: Option<String>,
    created_at: DateTime<Utc>,
    expires_at: DateTime<Utc>,
    max_uses: i32,
    use_count: i32,
    used_at: Option<DateTime<Utc>>,
    used_by: Option<Uuid>,
    used_by_name: Option<String>,
    revoked_at: Option<DateTime<Utc>>,
    revoked_by: Option<Uuid>,
    revoked_by_name: Option<String>,
}

impl Invite {
    fn is_open(&self, now: DateTime<Utc>) -> bool {
        self.used_at.is_none() && self.revoked_at.is_none() && self.expires_at > now
    }

    fn into_dto(self, now: DateTime<Utc>, cloudinary: &Cloudinary) -> GroupInviteDto {
        GroupInviteDto {
            id: self.id,
            // Spent tokens are useless to admins, so they are not handed out again.
            token: self.is_open(now).then_some(self.token),
            created_by: self.created_by,
            created_by_name: self.created_by_name,
            created_by_avatar_url: self
                .created_by_avatar
                .map(|id| cloudinary.image_url(&id, Delivery::Image)),
            created_at: self.created_at,
            expires_at: self.expires_at,
            max_uses: self.max_uses,
            use_count: self.use_count,
            used_at: self.used_at,
            used_by: self.used_by,
            used_by_name: self.used_by_name,
            revoked_at: self.revoked_at,
            revoked_by: self.revoked_by,
            revoked_by_name: self.revoked_by_name,
        }
    }
}

struct LockedMembership {
    owner_id: Uuid,
    actor: Actor,
    target: Target,
}

struct MuteLift {
    tenant_id: Uuid,
    target: Uuid,
    actor: Uuid,
    reason: UnmuteReason,
}

/// Recorded with the lifted mute, so the log tells a moderator's decision
/// apart from a promotion.
#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
enum UnmuteReason {
    Unmuted,
    Promoted,
}

/// Only the settings to change; `None` leaves one as it is.
pub struct GroupSettingsChanges<'a> {
    pub name: Option<&'a DisplayName>,
    /// `Some(None)` removes the picture.
    pub avatar_id: Option<Option<Uuid>>,
    pub group_type: Option<GroupType>,
    pub dalton_enabled: Option<bool>,
    pub ai_processing: Option<bool>,
    pub kept_days: Option<KeptDays>,
    pub school_days: Option<SchoolDays>,
    /// `Some(None)` forgets where the group is.
    pub holiday_region: Option<Option<HolidayRegion>>,
}

pub struct GroupAdminService {
    pub(super) db: PgPool,
    cloudinary: Cloudinary,
    asset_sweep: Wakeup,
}

/// Categories belong to exactly one kind of group, so a group that switched its
/// type keeps its old subjects but can only assign categories that fit now.
fn validate_category(group_type: GroupType, category: SubjectCategory) -> AppResult<()> {
    if group_type.allows_category(category) {
        Ok(())
    } else {
        Err(AppError::bad_request(format!(
            "This category is not available in this group. Allowed: {:?}.",
            group_type.subject_categories()
        )))
    }
}

/// A change to who belongs to the group or how, which also changes what the
/// affected member sees of it.
fn membership_changed(tenant_id: Uuid, member: Uuid) -> [Notice; 4] {
    let [admin_users, admin_groups] = Notice::admin_memberships();
    [
        Notice::group(tenant_id, GroupTopic::Members),
        Notice::account(member, AccountTopic::Groups),
        admin_users,
        admin_groups,
    ]
}

impl GroupAdminService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    async fn group_type(&self, tenant_id: Uuid) -> AppResult<GroupType> {
        sqlx::query_scalar!(
            r#"SELECT group_type AS "group_type: GroupType" FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found"))
    }

    pub async fn get_banned_users(&self, tenant_id: Uuid) -> AppResult<Vec<BannedMemberDto>> {
        let rows = sqlx::query!(
            r#"SELECT b.user_id, b.banned_at, u.name AS "name!",
                      avatar.public_id AS "avatar_public_id?"
               FROM group_bans b
               JOIN users u ON u.id = b.user_id
               LEFT JOIN assets avatar ON avatar.id = u.avatar_id
               WHERE b.tenant_id = $1"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(rows
            .into_iter()
            .map(|r| BannedMemberDto {
                generated_name: r.name.clone(),
                name: r.name,
                avatar_url: r
                    .avatar_public_id
                    .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
                user_id: r.user_id,
                banned_at: r.banned_at,
            })
            .collect())
    }

    pub async fn revert_ban(
        &self,
        tenant_id: Uuid,
        current_user_id: Uuid,
        target: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let unbanned = sqlx::query!(
            r#"DELETE FROM group_bans WHERE user_id = $1 AND tenant_id = $2"#,
            target,
            tenant_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if unbanned > 0 {
            SecurityEvent::new(SecurityEventKind::MemberUnbanned)
                .user(target)
                .actor(current_user_id)
                .tenant(tenant_id)
                .client(client)
                .record(&mut *tx)
                .await?;
        }

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Members)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Locks the group and reads the caller's and target's roles inside the
    /// membership transaction, so no concurrent change can make them stale.
    async fn lock_membership(
        tx: &mut PgConnection,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
    ) -> AppResult<LockedMembership> {
        let owner_id = lock_group_owner(tx, tenant_id).await?;

        let rows = sqlx::query!(
            r#"SELECT user_id, role_id FROM user_roles
               WHERE tenant_id = $1 AND user_id = ANY($2)"#,
            tenant_id,
            &[caller.user_id, target][..]
        )
        .fetch_all(&mut *tx)
        .await?;

        let role_of = |user_id: Uuid| {
            rows.iter()
                .find(|r| r.user_id == user_id)
                .map(|r| role_from_db(r.role_id))
                .transpose()
        };

        let target_role =
            role_of(target)?.ok_or_else(|| AppError::not_found("User is not a member"))?;

        Ok(LockedMembership {
            owner_id,
            actor: caller.resolve(owner_id, role_of(caller.user_id)?),
            target: Target {
                user_id: target,
                role: MemberRole::resolve(target_role, target == owner_id),
            },
        })
    }

    pub async fn change_member_role(
        &self,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
        new_role: Role,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let locked = Self::lock_membership(&mut tx, tenant_id, caller, target).await?;
        member_policy::ensure_can_change_role(locked.actor, locked.target, new_role)?;

        sqlx::query!(
            r#"UPDATE user_roles SET role_id = $1 WHERE user_id = $2 AND tenant_id = $3"#,
            new_role.db_id_i32(),
            target,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::MemberRoleChanged)
            .user(target)
            .actor(caller.user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "previousRole": locked.target.role, "newRole": new_role }))
            .record(&mut *tx)
            .await?;

        // Only members with the user role can be muted, so a promotion lifts
        // the mute instead of leaving a moderator who cannot moderate.
        if new_role != Role::User {
            Self::lift_mute(
                &mut tx,
                MuteLift {
                    tenant_id,
                    target,
                    actor: caller.user_id,
                    reason: UnmuteReason::Promoted,
                },
                client,
            )
            .await?;
        }

        publish(&mut *tx, membership_changed(tenant_id, target)).await?;
        tx.commit().await?;

        Ok(())
    }

    /// A no-op for a member who is already muted.
    pub async fn mute_member(
        &self,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let locked = Self::lock_membership(&mut tx, tenant_id, caller, target).await?;
        member_policy::ensure_can_mute(locked.actor, locked.target)?;

        let muted = sqlx::query!(
            r#"INSERT INTO group_mutes (tenant_id, user_id, muted_by) VALUES ($1, $2, $3)
               ON CONFLICT (tenant_id, user_id) DO NOTHING"#,
            tenant_id,
            target,
            caller.user_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected()
            > 0;

        if muted {
            SecurityEvent::new(SecurityEventKind::MemberMuted)
                .user(target)
                .actor(caller.user_id)
                .tenant(tenant_id)
                .client(client)
                .record(&mut *tx)
                .await?;
        }

        publish(&mut *tx, membership_changed(tenant_id, target)).await?;
        tx.commit().await?;

        Ok(())
    }

    /// A no-op for a member who is not muted.
    pub async fn unmute_member(
        &self,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let locked = Self::lock_membership(&mut tx, tenant_id, caller, target).await?;
        member_policy::ensure_can_mute(locked.actor, locked.target)?;

        Self::lift_mute(
            &mut tx,
            MuteLift {
                tenant_id,
                target,
                actor: caller.user_id,
                reason: UnmuteReason::Unmuted,
            },
            client,
        )
        .await?;

        publish(&mut *tx, membership_changed(tenant_id, target)).await?;
        tx.commit().await?;

        Ok(())
    }

    async fn lift_mute(
        tx: &mut PgConnection,
        lift: MuteLift,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let lifted = sqlx::query!(
            r#"DELETE FROM group_mutes WHERE tenant_id = $1 AND user_id = $2"#,
            lift.tenant_id,
            lift.target
        )
        .execute(&mut *tx)
        .await?
        .rows_affected()
            > 0;

        if lifted {
            SecurityEvent::new(SecurityEventKind::MemberUnmuted)
                .user(lift.target)
                .actor(lift.actor)
                .tenant(lift.tenant_id)
                .client(client)
                .metadata(json!({ "reason": lift.reason }))
                .record(&mut *tx)
                .await?;
        }

        Ok(())
    }

    pub async fn remove_member(
        &self,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
        ban: bool,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let locked = Self::lock_membership(&mut tx, tenant_id, caller, target).await?;
        member_policy::ensure_can_remove(locked.actor, locked.target)?;

        sqlx::query!(
            r#"DELETE FROM user_roles WHERE user_id = $1 AND tenant_id = $2"#,
            target,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        if ban {
            sqlx::query!(
                r#"INSERT INTO group_bans (user_id, tenant_id, banned_by)
                   VALUES ($1, $2, $3)"#,
                target,
                tenant_id,
                caller.user_id
            )
            .execute(&mut *tx)
            .await?;
        }

        SecurityEvent::new(SecurityEventKind::MemberRemoved)
            .user(target)
            .actor(caller.user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "banned": ban }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, membership_changed(tenant_id, target)).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The previous owner always stays in the group as an admin.
    pub async fn transfer_ownership(
        &self,
        tenant_id: Uuid,
        caller: Caller,
        target: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let locked = Self::lock_membership(&mut tx, tenant_id, caller, target).await?;
        member_policy::ensure_can_transfer_ownership(locked.actor, locked.target)?;
        let previous_owner = locked.owner_id;

        sqlx::query!(
            r#"UPDATE groups SET owner_id = $1 WHERE id = $2"#,
            target,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        // The owner's own role row is never consulted for rights, so both
        // sides of the handover simply hold admin.
        sqlx::query!(
            r#"UPDATE user_roles SET role_id = $1
               WHERE tenant_id = $2 AND user_id = ANY($3)"#,
            Role::Admin.db_id_i32(),
            tenant_id,
            &[previous_owner, target][..]
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::OwnershipTransferred)
            .user(target)
            .actor(caller.user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "previousOwnerId": previous_owner }))
            .record(&mut *tx)
            .await?;

        Self::lift_mute(
            &mut tx,
            MuteLift {
                tenant_id,
                target,
                actor: caller.user_id,
                reason: UnmuteReason::Promoted,
            },
            client,
        )
        .await?;

        let notices = [
            Notice::group(tenant_id, GroupTopic::Members),
            Notice::group(tenant_id, GroupTopic::Settings),
            Notice::account(target, AccountTopic::Groups),
            Notice::account(previous_owner, AccountTopic::Groups),
        ]
        .into_iter()
        .chain(Notice::admin_memberships());
        publish(&mut *tx, notices).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn update_settings(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        changes: GroupSettingsChanges<'_>,
    ) -> AppResult<()> {
        let GroupSettingsChanges {
            name,
            avatar_id,
            group_type,
            dalton_enabled,
            ai_processing,
            kept_days,
            school_days,
            holiday_region,
        } = changes;

        // One transaction, so a refused avatar leaves the name unchanged too.
        let mut tx = self.db.begin().await?;

        // The previous picture is left to the asset sweep.
        if let Some(Some(avatar_id)) = avatar_id {
            claim(&mut tx, &[avatar_id], AssetPurpose::GroupAvatar, user_id).await?;
        }

        // Settings left out keep their value. A region and a picture can be
        // cleared, so whether they changed travels apart from their value.
        let region = holiday_region.as_ref().and_then(Option::as_ref);
        let group_type_now = sqlx::query_scalar!(
            r#"UPDATE groups
               SET dalton_enabled = COALESCE($2, dalton_enabled),
                   group_type = COALESCE($3, group_type),
                   holiday_country = CASE WHEN $4 THEN $5 ELSE holiday_country END,
                   holiday_subdivision = CASE WHEN $4 THEN $6 ELSE holiday_subdivision END,
                   holiday_group = CASE WHEN $4 THEN $7 ELSE holiday_group END,
                   name = COALESCE($8, name),
                   avatar_id = CASE WHEN $9 THEN $10 ELSE avatar_id END,
                   ai_processing = COALESCE($11, ai_processing),
                   kept_days = COALESCE($12, kept_days)
               WHERE id = $1
               RETURNING group_type AS "group_type: GroupType""#,
            tenant_id,
            dalton_enabled,
            group_type as Option<GroupType>,
            holiday_region.is_some(),
            region.map(HolidayRegion::country),
            region.and_then(HolidayRegion::subdivision),
            region.and_then(HolidayRegion::group),
            name.map(DisplayName::as_str),
            avatar_id.is_some(),
            avatar_id.flatten(),
            ai_processing,
            kept_days.map(i32::from),
        )
        .fetch_one(&mut *tx)
        .await?;
        if kept_days.is_some_and(|days| !days.suits(group_type_now)) {
            return Err(AppError::bad_request(
                "Only a group of the upper school keeps its tasks for two years.",
            ));
        }

        if let Some(days) = &school_days {
            change_school_days(&mut tx, tenant_id, days).await?;
        }

        // The pseudo-subject disappears with the setting, so its lessons
        // cannot outlive it. Dalton subject flags stay for a re-enable.
        if dalton_enabled == Some(false)
            && remove_lessons_from_today(&mut tx, tenant_id, LeavingLessons::Dalton).await?
        {
            crate::push::schedule(&mut tx, tenant_id, user_id, [None], None).await?;
        }

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:rename', $2)"#,
            user_id,
            json!({
                "name": name.map(DisplayName::as_str),
                "avatarId": avatar_id,
                "groupType": group_type,
                "daltonEnabled": dalton_enabled,
                "aiProcessing": ai_processing,
                "keptDays": kept_days,
                "schoolDays": school_days,
                "holidayRegion": holiday_region
                    .as_ref()
                    .map(|region| region.as_ref().map(HolidayRegionDto::from)),
            })
        )
        .execute(&mut *tx)
        .await?;

        // Disabling Dalton takes its lessons out of the schedule, as other
        // school days do with theirs, and another region gives it other
        // holidays.
        let schedule_changed =
            (dalton_enabled.is_some() || school_days.is_some() || holiday_region.is_some())
                .then_some(GroupTopic::Schedule);
        // Tasks say whether a solution can be generated for them.
        let tasks_changed = ai_processing.is_some().then_some(GroupTopic::Tasks);
        let notices = [Some(GroupTopic::Settings), schedule_changed, tasks_changed]
            .into_iter()
            .flatten()
            .map(|topic| Notice::group(tenant_id, topic))
            .chain([Notice::admin(AdminTopic::Groups)]);
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        if avatar_id.is_some() {
            self.asset_sweep.wake();
        }

        Ok(())
    }

    pub async fn get_permissions(&self, tenant_id: Uuid) -> AppResult<GroupPermissions> {
        let group = sqlx::query!(r#"SELECT permissions FROM groups WHERE id = $1"#, tenant_id)
            .fetch_optional(&self.db)
            .await?
            .ok_or_else(|| AppError::not_found("Group not found"))?;

        Ok(GroupPermissions::from_json_with_defaults(
            &group.permissions,
        ))
    }

    pub async fn update_permissions(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        changes: &BTreeMap<Permission, Role>,
        client: &ClientInfo,
    ) -> AppResult<GroupPermissions> {
        let mut tx = self.db.begin().await?;

        // Locked, so two concurrent changes cannot each merge into the same
        // stale permissions and drop the other's.
        let group = sqlx::query!(
            r#"SELECT permissions FROM groups WHERE id = $1 FOR UPDATE"#,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found"))?;

        let mut merged = GroupPermissions::from_json_with_defaults(&group.permissions);
        for (&permission, &role) in changes {
            merged.set_required_role(permission, role);
        }
        let merged_json = json!(merged);

        sqlx::query!(
            r#"UPDATE groups SET permissions = $1 WHERE id = $2"#,
            merged_json,
            tenant_id
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::PermissionsChanged)
            .actor(user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "changes": changes, "permissions": merged_json }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Settings)]).await?;
        tx.commit().await?;

        Ok(merged)
    }

    pub async fn delete_group(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // Read before the cascade removes them: every member loses the group.
        let members = sqlx::query_scalar!(
            r#"SELECT user_id FROM user_roles WHERE tenant_id = $1"#,
            tenant_id
        )
        .fetch_all(&mut *tx)
        .await?;

        // Everything in the group cascades with it; the asset sweep deletes
        // the files its items and avatar leave behind.
        let name = sqlx::query_scalar!(
            r#"DELETE FROM groups WHERE id = $1 RETURNING name"#,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found"))?;

        SecurityEvent::new(SecurityEventKind::GroupDeleted)
            .actor(user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "groupName": name }))
            .record(&mut *tx)
            .await?;

        // The group's own notice reaches the streams of its invite links,
        // which stop opening with it.
        let notices = members
            .into_iter()
            .map(|member| Notice::account(member, AccountTopic::Groups))
            .chain([Notice::group(tenant_id, GroupTopic::Settings)])
            .chain(Notice::admin_memberships());
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    pub async fn create_subject(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        name: &DisplayName,
        category: Option<SubjectCategory>,
        is_dalton: bool,
    ) -> AppResult<SubjectDto> {
        let group_type = self.group_type(tenant_id).await?;
        let category = category.unwrap_or_else(|| group_type.default_category());
        validate_category(group_type, category)?;

        let mut tx = self.db.begin().await?;

        let row = sqlx::query!(
            r#"INSERT INTO subjects (tenant_id, name, category, is_dalton) VALUES ($1, $2, $3, $4)
               RETURNING id, name, category AS "category: SubjectCategory", is_dalton"#,
            tenant_id,
            name.as_str(),
            category as SubjectCategory,
            is_dalton
        )
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, SUBJECT_NAME_TAKEN))?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:subject:create', $2)"#,
            user_id,
            json!({ "subjectId": row.id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(SubjectDto {
            id: row.id,
            name: row.name,
            category: row.category,
            is_dalton: row.is_dalton,
            courses: Vec::new(),
        })
    }

    pub async fn update_subject(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        name: Option<&DisplayName>,
        category: Option<SubjectCategory>,
        is_dalton: Option<bool>,
    ) -> AppResult<()> {
        let realign = match category {
            Some(category) => {
                let group_type = self.group_type(tenant_id).await?;
                validate_category(group_type, category)?;
                Some((group_type, category))
            }
            None => None,
        };

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE subjects
               SET name = COALESCE($3, name),
                   category = COALESCE($4, category),
                   is_dalton = COALESCE($5, is_dalton)
               WHERE id = $1 AND tenant_id = $2
               RETURNING id"#,
            id,
            tenant_id,
            name.map(DisplayName::as_str),
            category as Option<SubjectCategory>,
            is_dalton
        )
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, SUBJECT_NAME_TAKEN))?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        if let Some((group_type, category)) = realign {
            realign_course_types(&mut *tx, id, group_type, category).await?;
        }

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:subject:update', $2)"#,
            user_id,
            json!({ "subjectId": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_subject(&self, tenant_id: Uuid, user_id: Uuid, id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // The row lock makes lessons, courses and tasks that would reference
        // the subject wait until it is gone, so the check below cannot go stale.
        // Lessons of timetables that are over do not hold it back.
        let subject = sqlx::query!(
            r#"SELECT name,
                      EXISTS (
                          SELECT 1 FROM lessons l
                          JOIN timetable_lessons tl ON tl.lesson_id = l.id
                          WHERE l.subject_id = s.id
                            AND tl.timetable_id IN (SELECT timetables_from_today($2))
                      ) OR EXISTS (SELECT 1 FROM courses WHERE subject_id = s.id) AS "referenced!"
               FROM subjects s
               WHERE id = $1 AND tenant_id = $2
               FOR UPDATE"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        if subject.referenced {
            return Err(AppError::bad_request(
                "Subject is still referenced. Delete the referencing schedules or courses first.",
            ));
        }

        // Tasks and notes outlive their subject: they keep its name as a
        // custom label.
        sqlx::query!(
            r#"UPDATE items
               SET custom_subject = $2, subject_id = NULL, course_id = NULL
               WHERE subject_id = $1"#,
            id,
            subject.name
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(
            r#"UPDATE notes
               SET custom_subject = $2, subject_id = NULL, course_id = NULL
               WHERE subject_id = $1"#,
            id,
            subject.name
        )
        .execute(&mut *tx)
        .await?;

        // So do the lessons of earlier timetables.
        sqlx::query!(
            r#"UPDATE lessons SET former_subject_name = $2, subject_id = NULL
               WHERE subject_id = $1"#,
            id,
            subject.name
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(r#"DELETE FROM subjects WHERE id = $1"#, id)
            .execute(&mut *tx)
            .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:subject:delete', $2)"#,
            user_id,
            json!({ "subjectId": id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The type a course of this subject has to get, which only a GK/LK subject
    /// in an Abitur group leaves up to the client.
    async fn course_type_for_subject(
        &self,
        tenant_id: Uuid,
        subject_id: Uuid,
        requested: Option<CourseType>,
    ) -> AppResult<Option<CourseType>> {
        let category = sqlx::query_scalar!(
            r#"SELECT category AS "category: SubjectCategory" FROM subjects WHERE id = $1 AND tenant_id = $2"#,
            subject_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        let group_type = self.group_type(tenant_id).await?;
        resolve_course_type(group_type, category, requested)
            .map_err(|_| AppError::bad_request("This course type is set by the subject."))
    }

    pub async fn create_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        subject_id: Uuid,
        name: &DisplayName,
        course_type: Option<CourseType>,
    ) -> AppResult<CourseDto> {
        let course_type = self
            .course_type_for_subject(tenant_id, subject_id, course_type)
            .await?;

        let mut tx = self.db.begin().await?;

        let course = sqlx::query_as!(
            CourseDto,
            r#"INSERT INTO courses (tenant_id, name, subject_id, course_type) VALUES ($1, $2, $3, $4)
               RETURNING id, name, course_type AS "course_type: CourseType""#,
            tenant_id,
            name.as_str(),
            subject_id,
            course_type as Option<CourseType>
        )
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, COURSE_NAME_TAKEN))?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
            user_id,
            "group-admin:course:create",
            json!({ "courseId": course.id, "subjectId": subject_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(course)
    }

    pub async fn update_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        course_id: Uuid,
        name: &DisplayName,
        course_type: Option<CourseType>,
    ) -> AppResult<CourseDto> {
        let course = sqlx::query!(
            r#"SELECT subject_id, course_type AS "course_type: CourseType"
               FROM courses WHERE id = $1 AND tenant_id = $2"#,
            course_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Course not found"))?;

        // A request that only renames the course keeps the type it has. A stale
        // 'zk' under a GK/LK subject is not a valid pick, so it falls back.
        let requested =
            course_type.or_else(|| course.course_type.filter(|kept| *kept != CourseType::Zk));
        let course_type = self
            .course_type_for_subject(tenant_id, course.subject_id, requested)
            .await?;

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE courses SET name = $1, course_type = $2 WHERE id = $3"#,
            name.as_str(),
            course_type as Option<CourseType>,
            course_id
        )
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, COURSE_NAME_TAKEN))?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
            user_id,
            "group-admin:course:update",
            json!({ "courseId": course_id, "name": name.as_str() })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(CourseDto {
            id: course_id,
            name: name.as_str().to_owned(),
            course_type,
        })
    }

    pub async fn delete_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        course_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // Deleting the course also removes its enrollments, and its lessons
        // from today on. Select the audience before both disappear.
        let course = sqlx::query!(
            r#"WITH affected AS (
                 INSERT INTO push_deliveries (session_id, tenant_id)
                 SELECT d.session_id, m.tenant_id
                 FROM user_roles m JOIN push_devices d ON d.user_id = m.user_id
                 WHERE m.tenant_id = $2 AND m.user_id <> $3
                   AND d.renewed_at > now() - interval '30 days'
                   AND receives_push(m, ARRAY[$1::uuid])
                   AND (EXISTS (
                            SELECT FROM lessons l
                            JOIN timetable_lessons tl ON tl.lesson_id = l.id
                            WHERE l.course_id = $1
                              AND tl.timetable_id IN (SELECT timetables_from_today($2)))
                        OR EXISTS (
                            SELECT FROM schedule_subs
                            WHERE tenant_id = $2 AND course_id = $1
                              AND week_start >= date_trunc('week', now())::date))
               )
               SELECT name, ARRAY(SELECT user_id FROM user_courses
                                  WHERE course_id = $1) AS "members!"
               FROM courses WHERE id = $1 AND tenant_id = $2
               FOR UPDATE"#,
            course_id,
            tenant_id,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Course not found"))?;

        // Past weeks keep the lessons, whose they were and what became of them.
        remove_lessons_from_today(&mut tx, tenant_id, LeavingLessons::OfCourse(course_id)).await?;
        keep_past_courses(&mut tx, tenant_id, &course.members).await?;
        sqlx::query!(
            r#"DELETE FROM schedule_subs sub USING lessons l, groups g
               WHERE l.id = sub.lesson_id AND g.id = sub.tenant_id AND sub.course_id = $1
                 AND schedule_sub_date(sub.week_start, sub.day, l.day)
                     >= (now() AT TIME ZONE g.time_zone)::date"#,
            course_id
        )
        .execute(&mut *tx)
        .await?;
        sqlx::query!(
            r#"UPDATE lessons
               SET former_course_id = course_id, former_course_name = $2, course_id = NULL
               WHERE course_id = $1"#,
            course_id,
            course.name
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(r#"DELETE FROM courses WHERE id = $1"#, course_id)
            .execute(&mut *tx)
            .await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
            user_id,
            "group-admin:course:delete",
            json!({ "courseId": course_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Subjects),
                Notice::group(tenant_id, GroupTopic::Schedule),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn get_invites(&self, tenant_id: Uuid) -> AppResult<Vec<GroupInviteDto>> {
        let invites = sqlx::query_as!(
            Invite,
            r#"SELECT id, token, created_by, created_at, expires_at, max_uses, use_count,
                      used_at, used_by, revoked_at, revoked_by,
                      (SELECT name FROM users WHERE id = created_by) AS created_by_name,
                      (SELECT a.public_id FROM users u JOIN assets a ON a.id = u.avatar_id
                       WHERE u.id = created_by) AS created_by_avatar,
                      (SELECT name FROM users WHERE id = used_by) AS used_by_name,
                      (SELECT name FROM users WHERE id = revoked_by) AS revoked_by_name
               FROM group_invites
               WHERE tenant_id = $1
               ORDER BY created_at DESC"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        let now = Utc::now();
        Ok(invites
            .into_iter()
            .map(|i| i.into_dto(now, &self.cloudinary))
            .collect())
    }

    /// The group's open invite for several people, created if it has none.
    /// A group has one at a time, so there is a single link to revoke when it
    /// spreads further than it should.
    pub async fn ensure_shared_invite(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<GroupInviteDto> {
        let mut tx = self.db.begin().await?;

        // Two moderators asking at once must end up with the same invite.
        let group_type = sqlx::query_scalar!(
            r#"SELECT group_type AS "group_type: GroupType" FROM groups
               WHERE id = $1 FOR NO KEY UPDATE"#,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found."))?;

        let open_invite = sqlx::query_as!(
            Invite,
            r#"SELECT id, token, created_by, created_at, expires_at, max_uses, use_count,
                      used_at, used_by, revoked_at, revoked_by,
                      (SELECT name FROM users WHERE id = created_by) AS created_by_name,
                      (SELECT a.public_id FROM users u JOIN assets a ON a.id = u.avatar_id
                       WHERE u.id = created_by) AS created_by_avatar,
                      (SELECT name FROM users WHERE id = used_by) AS used_by_name,
                      (SELECT name FROM users WHERE id = revoked_by) AS revoked_by_name
               FROM group_invites
               WHERE tenant_id = $1 AND max_uses > 1
                 AND expires_at > now() AND used_at IS NULL AND revoked_at IS NULL
               ORDER BY created_at DESC
               LIMIT 1"#,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?;

        if let Some(invite) = open_invite {
            return Ok(invite.into_dto(Utc::now(), &self.cloudinary));
        }

        let token = InviteToken::generate();
        let invite = sqlx::query_as!(
            Invite,
            r#"INSERT INTO group_invites (token, tenant_id, created_by, expires_at, max_uses)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id, token, created_by, created_at, expires_at, max_uses, use_count,
                         used_at, used_by, revoked_at, revoked_by,
                         (SELECT name FROM users WHERE id = created_by) AS created_by_name,
                         (SELECT a.public_id FROM users u JOIN assets a ON a.id = u.avatar_id
                          WHERE u.id = created_by) AS created_by_avatar,
                         (SELECT name FROM users WHERE id = used_by) AS used_by_name,
                         (SELECT name FROM users WHERE id = revoked_by) AS revoked_by_name"#,
            token.as_str(),
            tenant_id,
            user_id,
            Utc::now() + INVITE_TTL,
            shared_invite_capacity(group_type)
        )
        .fetch_one(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::InviteCreated)
            .actor(user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({
                "inviteId": invite.id,
                "expiresAt": invite.expires_at,
                "maxUses": invite.max_uses,
            }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Members)]).await?;
        tx.commit().await?;

        Ok(invite.into_dto(Utc::now(), &self.cloudinary))
    }

    pub async fn revoke_invite(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        invite_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let rows_affected = sqlx::query!(
            r#"UPDATE group_invites
               SET revoked_at = now(), revoked_by = $1
               WHERE id = $2 AND tenant_id = $3 AND revoked_at IS NULL AND used_at IS NULL"#,
            user_id,
            invite_id,
            tenant_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if rows_affected == 0 {
            return Err(AppError::bad_request(
                "Invite not found or already used/revoked.",
            ));
        }

        SecurityEvent::new(SecurityEventKind::InviteRevoked)
            .actor(user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "inviteId": invite_id }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Members)]).await?;
        tx.commit().await?;

        Ok(())
    }
}

/// Keeps the courses of a subject consistent with its category: a
/// Zusatzkurs subject makes all of them ZK, a regular group strips the type
/// entirely, and any other Abitur subject keeps the GK/LK picks it already
/// has while giving untyped courses the default.
async fn realign_course_types<'e>(
    db: impl PgExecutor<'e>,
    subject_id: Uuid,
    group_type: GroupType,
    category: SubjectCategory,
) -> AppResult<()> {
    if !group_type.uses_course_types() {
        sqlx::query!(
            r#"UPDATE courses SET course_type = NULL
               WHERE subject_id = $1 AND course_type IS NOT NULL"#,
            subject_id
        )
        .execute(db)
        .await?;

        return Ok(());
    }

    if category == SubjectCategory::Zk {
        sqlx::query!(
            r#"UPDATE courses SET course_type = 'zk'
               WHERE subject_id = $1 AND course_type IS DISTINCT FROM 'zk'"#,
            subject_id
        )
        .execute(db)
        .await?;

        return Ok(());
    }

    sqlx::query!(
        r#"UPDATE courses SET course_type = $2
           WHERE subject_id = $1 AND (course_type IS NULL OR course_type = 'zk')"#,
        subject_id,
        CourseType::Gk as CourseType
    )
    .execute(db)
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_membership_change_reaches_the_admin_area() {
        let notices = membership_changed(Uuid::nil(), Uuid::nil());

        assert!(notices.contains(&Notice::admin(AdminTopic::Users)));
        assert!(notices.contains(&Notice::admin(AdminTopic::Groups)));
    }

    fn shared_invite(now: DateTime<Utc>) -> Invite {
        Invite {
            id: Uuid::nil(),
            token: "secret".to_owned(),
            created_by: None,
            created_by_name: None,
            created_by_avatar: None,
            created_at: now,
            expires_at: now + INVITE_TTL,
            max_uses: 50,
            use_count: 12,
            used_at: None,
            used_by: None,
            used_by_name: None,
            revoked_at: None,
            revoked_by: None,
            revoked_by_name: None,
        }
    }

    #[test]
    fn a_shared_invite_hands_out_its_token_until_it_no_longer_opens() {
        let now = Utc::now();
        let cloudinary = Cloudinary::for_tests();
        let used_up = Invite {
            use_count: 50,
            used_at: Some(now),
            ..shared_invite(now)
        };
        let revoked = Invite {
            revoked_at: Some(now),
            ..shared_invite(now)
        };

        assert!(
            shared_invite(now)
                .into_dto(now, &cloudinary)
                .token
                .is_some()
        );
        assert!(used_up.into_dto(now, &cloudinary).token.is_none());
        assert!(revoked.into_dto(now, &cloudinary).token.is_none());
        assert!(
            shared_invite(now)
                .into_dto(now + INVITE_TTL, &cloudinary)
                .token
                .is_none()
        );
    }
}
