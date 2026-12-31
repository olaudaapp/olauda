use crate::{
    activity_log::record_activity,
    assets::service::{AssetPurpose, claim},
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        group_type::GroupType,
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
        dto::BannedMemberDto,
        member_policy::{self, Actor, Caller, Target},
        service::{delete_group_row, lock_group_owner, role_from_db},
    },
    holidays::dto::HolidayRegionDto,
    realtime::event::{AccountTopic, AdminTopic, GroupTopic, Notice, publish},
    schedule_editor::service::{change_school_days, remove_dalton_lessons},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
    user::service::drop_courses,
};
use serde::Serialize;
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::collections::BTreeMap;
use uuid::Uuid;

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
    pub limits_exams: Option<bool>,
    pub kept_days: Option<KeptDays>,
    pub school_days: Option<SchoolDays>,
    /// `Some(None)` forgets where the group is.
    pub holiday_region: Option<Option<HolidayRegion>>,
}

pub struct GroupAdminService {
    pub(super) db: PgPool,
    pub(super) cloudinary: Cloudinary,
    asset_sweep: Wakeup,
}

impl GroupAdminService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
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

        publish(&mut *tx, Notice::membership(tenant_id, target)).await?;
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

        publish(&mut *tx, Notice::membership(tenant_id, target)).await?;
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

        publish(&mut *tx, Notice::membership(tenant_id, target)).await?;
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
        drop_courses(&mut tx, target, tenant_id).await?;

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

        publish(&mut *tx, Notice::membership(tenant_id, target)).await?;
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
            limits_exams,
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
                   kept_days = COALESCE($12, kept_days),
                   limits_exams = COALESCE($13, limits_exams)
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
            limits_exams,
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
        if dalton_enabled == Some(false) {
            remove_dalton_lessons(&mut tx, tenant_id, user_id).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:rename",
            json!({
                "name": name.map(DisplayName::as_str),
                "avatarId": avatar_id,
                "groupType": group_type,
                "daltonEnabled": dalton_enabled,
                "aiProcessing": ai_processing,
                "limitsExams": limits_exams,
                "keptDays": kept_days,
                "schoolDays": school_days,
                "holidayRegion": holiday_region
                    .as_ref()
                    .map(|region| region.as_ref().map(HolidayRegionDto::from)),
            }),
        )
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
            .ok_or_else(AppError::group_not_found)?;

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
        .ok_or_else(AppError::group_not_found)?;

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

        let deleted = delete_group_row(&mut tx, tenant_id)
            .await?
            .ok_or_else(AppError::group_not_found)?;

        SecurityEvent::new(SecurityEventKind::GroupDeleted)
            .actor(user_id)
            .tenant(tenant_id)
            .client(client)
            .metadata(json!({ "groupName": deleted.name }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, deleted.notices()).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }
}
