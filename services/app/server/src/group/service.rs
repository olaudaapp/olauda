use super::{
    dto::{
        CourseSetup, GroupMemberDto, GroupStatusDto, GroupSummaryDto, InviteAcceptedDto,
        InviteCreatedDto, InvitePreviewDto,
    },
    invite_token::InviteToken,
    member_policy::{self, Caller, Target},
};
use crate::{
    activity_log::record_activity,
    assets::service::{AssetPurpose, claim},
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        group_type::GroupType,
        kept_days::KeptDays,
        link_preview::LinkPreview,
        locale::Locale,
        names::DisplayName,
        open_holidays::HolidayRegion,
        permission::{GroupPermissions, Standing},
        role::{MemberRole, Role},
        school_rules::SchoolRules,
        school_week::SchoolDays,
    },
    error::{AppError, AppResult},
    holidays::dto::HolidayRegionDto,
    identity::{extractors::TenantContext, standing::is_superadmin},
    realtime::event::{AccountTopic, GroupTopic, Notice, publish},
    schedule::dto::ScheduleConfigDto,
    schedule_editor::service::create_first_timetable,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
    user::{
        landing_group::{remember_visited_group, resolve_landing_group},
        service::drop_courses,
    },
};
use chrono::{DateTime, Utc};
use serde_json::{Value, json};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

pub(crate) const INVITE_TTL: chrono::TimeDelta = chrono::TimeDelta::days(7);

/// Locks the group row for the rest of the transaction. Every change to a
/// group's membership takes this lock first, so an owner check in one request
/// cannot interleave with an ownership transfer in another.
pub(crate) async fn lock_group_owner(conn: &mut PgConnection, tenant_id: Uuid) -> AppResult<Uuid> {
    sqlx::query_scalar!(
        r#"SELECT owner_id FROM groups WHERE id = $1 FOR UPDATE"#,
        tenant_id
    )
    .fetch_optional(conn)
    .await?
    .ok_or_else(AppError::group_not_found)
}

/// Takes a user whose account is being deleted out of all their groups and
/// returns those groups. The cascade would remove the memberships as well,
/// but without saying which groups just lost a member.
pub(crate) async fn leave_all_groups(
    conn: &mut PgConnection,
    user_id: Uuid,
) -> AppResult<Vec<Uuid>> {
    let groups = sqlx::query_scalar!(
        r#"DELETE FROM user_roles WHERE user_id = $1 AND tenant_id IS NOT NULL
           RETURNING tenant_id AS "tenant_id!""#,
        user_id
    )
    .fetch_all(conn)
    .await?;

    Ok(groups)
}

/// What everyone has to hear once an account that belonged to `groups` is gone.
pub(crate) fn account_deleted_notices(
    user_id: Uuid,
    groups: Vec<Uuid>,
) -> impl Iterator<Item = Notice> {
    std::iter::once(Notice::account(user_id, AccountTopic::Security))
        .chain(
            groups
                .into_iter()
                .map(|group| Notice::group(group, GroupTopic::Members)),
        )
        .chain(Notice::admin_memberships())
}

/// A group that was just deleted, with everyone who belonged to it.
pub(crate) struct DeletedGroup {
    id: Uuid,
    pub name: String,
    members: Vec<Uuid>,
}

impl DeletedGroup {
    /// The group's own notice reaches the streams of its invite links, which
    /// stop opening with it.
    pub fn notices(self) -> impl Iterator<Item = Notice> {
        self.members
            .into_iter()
            .map(|member| Notice::account(member, AccountTopic::Groups))
            .chain([Notice::group(self.id, GroupTopic::Settings)])
            .chain(Notice::admin_memberships())
    }
}

/// Everything in the group cascades with it; the asset sweep deletes the files
/// its items and avatar leave behind. `None` if there is no such group.
pub(crate) async fn delete_group_row(
    conn: &mut PgConnection,
    group_id: Uuid,
) -> AppResult<Option<DeletedGroup>> {
    // Read before the cascade removes them: every member loses the group.
    let members = sqlx::query_scalar!(
        r#"SELECT user_id FROM user_roles WHERE tenant_id = $1"#,
        group_id
    )
    .fetch_all(&mut *conn)
    .await?;
    let name = sqlx::query_scalar!(
        r#"DELETE FROM groups WHERE id = $1 RETURNING name"#,
        group_id
    )
    .fetch_optional(conn)
    .await?;

    Ok(name.map(|name| DeletedGroup {
        id: group_id,
        name,
        members,
    }))
}

/// Members keep their memberships and content; the tenant check turns every
/// request to a banned group away. Returns its name, `None` if there is no
/// such group. Banning twice keeps the original date.
pub async fn set_banned(
    conn: &mut PgConnection,
    group_id: Uuid,
    banned: bool,
) -> AppResult<Option<String>> {
    let name = sqlx::query_scalar!(
        r#"UPDATE groups SET banned_at = CASE WHEN $2 THEN COALESCE(banned_at, now()) END
           WHERE id = $1
           RETURNING name"#,
        group_id,
        banned
    )
    .fetch_optional(conn)
    .await?;
    Ok(name)
}

/// Takes the picture from the group that has it and returns what to announce.
pub async fn remove_picture(conn: &mut PgConnection, asset_id: Uuid) -> AppResult<Vec<Notice>> {
    let groups = sqlx::query_scalar!(
        r#"UPDATE groups SET avatar_id = NULL WHERE avatar_id = $1 RETURNING id"#,
        asset_id
    )
    .fetch_all(conn)
    .await?;

    Ok(groups
        .into_iter()
        .map(|group| Notice::group(group, GroupTopic::Settings))
        .collect())
}

/// An unknown id means the `roles` table and `Role` drifted apart, which must
/// surface as an error rather than quietly demote someone to a plain member.
pub(crate) fn role_from_db(id: i32) -> AppResult<Role> {
    Role::from_db_id(id.into()).ok_or_else(|| AppError::internal(format!("Unknown role id {id}")))
}

fn kept_days_from_db(days: i32) -> AppResult<KeptDays> {
    KeptDays::try_from(days).map_err(AppError::internal)
}

pub struct CreateGroupParams<'a> {
    pub user_id: Uuid,
    pub group_name: &'a DisplayName,
    /// An upload of the creator for this purpose.
    pub avatar_id: Option<Uuid>,
    pub group_type: GroupType,
    pub dalton_enabled: bool,
    pub holiday_region: Option<HolidayRegion>,
    /// `None` leaves it to the school law of the region.
    pub limits_exams: Option<bool>,
    pub client: &'a ClientInfo,
}

/// A group with where the caller stands in it.
struct GroupRow {
    id: Uuid,
    name: String,
    owner_id: Uuid,
    schedule_config: Value,
    school_days: Vec<i32>,
    kept_days: i32,
    avatar_public_id: Option<String>,
    permissions: Value,
    group_type: GroupType,
    dalton_enabled: bool,
    ai_processing: bool,
    limits_exams: Option<bool>,
    holiday_country: Option<String>,
    holiday_subdivision: Option<String>,
    holiday_group: Option<String>,
    time_zone: String,
    role_id: i32,
    done_course_setup: bool,
    personalized: bool,
    offers_course_choice: bool,
    banned: bool,
    muted: bool,
    notifications: bool,
}

/// An invite for one person, as it was just created.
pub(super) struct NewInvite {
    pub id: Uuid,
    pub token: InviteToken,
    pub expires_at: DateTime<Utc>,
}

/// Creates an invite for one person within the caller's transaction.
pub(super) async fn create_invite_for(
    conn: &mut PgConnection,
    tenant_id: Uuid,
    user_id: Uuid,
    client: &ClientInfo,
) -> AppResult<NewInvite> {
    let token = InviteToken::generate();
    let expires_at = Utc::now() + INVITE_TTL;

    let id = sqlx::query_scalar!(
        r#"INSERT INTO group_invites (token, tenant_id, created_by, expires_at)
           VALUES ($1, $2, $3, $4)
           RETURNING id"#,
        token.as_str(),
        tenant_id,
        user_id,
        expires_at
    )
    .fetch_one(&mut *conn)
    .await?;

    SecurityEvent::new(SecurityEventKind::InviteCreated)
        .actor(user_id)
        .tenant(tenant_id)
        .client(client)
        .metadata(json!({ "inviteId": id, "expiresAt": expires_at }))
        .record(&mut *conn)
        .await?;

    publish(&mut *conn, [Notice::group(tenant_id, GroupTopic::Members)]).await?;

    Ok(NewInvite {
        id,
        token,
        expires_at,
    })
}

fn invitation(locale: Locale) -> &'static str {
    match locale {
        Locale::De => "Du wurdest eingeladen, dieser Gruppe in Olauda beizutreten.",
        Locale::En => "You’re invited to join this group on Olauda.",
        Locale::Es => "Te invitaron a unirte a este grupo en Olauda.",
        Locale::Fr => "Tu es invité à rejoindre ce groupe sur Olauda.",
        Locale::Tr => "Olauda’da bu gruba katılmaya davet edildin.",
    }
}

/// An invite that still opens, as its preview shows it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenInvite {
    pub group_id: Uuid,
    pub group_name: String,
    pub avatar_public_id: Option<String>,
    pub member_count: i64,
    pub viewer_is_member: bool,
    pub expires_at: DateTime<Utc>,
}

pub struct AcceptInviteParams<'a> {
    pub user_id: Uuid,
    pub token: &'a InviteToken,
    pub client: &'a ClientInfo,
}

pub struct GroupService {
    db: PgPool,
    cloudinary: Cloudinary,
}

impl GroupService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
        }
    }

    pub async fn create_group(&self, params: CreateGroupParams<'_>) -> AppResult<Uuid> {
        let CreateGroupParams {
            user_id,
            group_name,
            avatar_id,
            group_type,
            dalton_enabled,
            holiday_region,
            limits_exams,
            client,
        } = params;

        let mut tx = self.db.begin().await?;

        if let Some(avatar_id) = avatar_id {
            claim(&mut tx, &[avatar_id], AssetPurpose::GroupAvatar, user_id).await?;
        }

        let group_id = sqlx::query_scalar!(
            r#"INSERT INTO groups (name, avatar_id, owner_id, group_type, dalton_enabled,
                                  holiday_country, holiday_subdivision, holiday_group,
                                  limits_exams)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id"#,
            group_name.as_str(),
            avatar_id,
            user_id,
            group_type as GroupType,
            dalton_enabled,
            holiday_region.as_ref().map(HolidayRegion::country),
            holiday_region.as_ref().and_then(HolidayRegion::subdivision),
            holiday_region.as_ref().and_then(HolidayRegion::group),
            limits_exams
        )
        .fetch_one(&mut *tx)
        .await?;

        create_first_timetable(&mut tx, group_id).await?;

        sqlx::query!(
            r#"INSERT INTO user_roles (user_id, role_id, tenant_id) VALUES ($1, $2, $3)"#,
            user_id,
            Role::Admin.db_id_i32(),
            group_id
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::GroupCreated)
            .actor(user_id)
            .tenant(group_id)
            .client(client)
            .metadata(json!({
                "groupName": group_name.as_str(),
                "groupType": group_type,
                "daltonEnabled": dalton_enabled,
                "holidayRegion": holiday_region.as_ref().map(HolidayRegionDto::from),
                "limitsExams": limits_exams,
            }))
            .record(&mut *tx)
            .await?;

        let notices = std::iter::once(Notice::account(user_id, AccountTopic::Groups))
            .chain(Notice::admin_memberships());
        publish(&mut *tx, notices).await?;
        tx.commit().await?;

        Ok(group_id)
    }

    pub async fn get_status(&self, user_id: Option<Uuid>) -> AppResult<GroupStatusDto> {
        let Some(user_id) = user_id else {
            return Ok(GroupStatusDto {
                authenticated: false,
                groups: Vec::new(),
                landing_group_id: None,
            });
        };

        // Independent reads, so they run concurrently.
        let (is_superadmin, landing_group_id, memberships) = tokio::try_join!(
            is_superadmin(&self.db, user_id),
            resolve_landing_group(&self.db, user_id),
            self.memberships(user_id),
        )?;

        let groups = memberships
            .into_iter()
            .map(|group| {
                let has_owner_rights = is_superadmin || group.owner_id == user_id;
                self.summary(group, has_owner_rights)
            })
            .collect::<AppResult<_>>()?;

        Ok(GroupStatusDto {
            authenticated: true,
            groups,
            landing_group_id,
        })
    }

    fn summary(&self, group: GroupRow, has_owner_rights: bool) -> AppResult<GroupSummaryDto> {
        let role = role_from_db(group.role_id)?;
        let standing = Standing::resolve(role, has_owner_rights, group.muted);
        let permissions = GroupPermissions::from_json_with_defaults(&group.permissions);
        let effective_permissions = permissions.effective_permissions(standing);
        let holiday_region = HolidayRegion::from_stored(
            group.holiday_country,
            group.holiday_subdivision,
            group.holiday_group,
        );
        let rules = SchoolRules::of(holiday_region.as_ref());

        Ok(GroupSummaryDto {
            id: group.id,
            name: group.name,
            owner_id: group.owner_id,
            role,
            schedule_config: ScheduleConfigDto::from_stored(group.schedule_config),
            school_days: SchoolDays::from_stored(group.school_days),
            kept_days: kept_days_from_db(group.kept_days)?,
            avatar_url: group
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
            permissions,
            group_type: group.group_type,
            dalton_enabled: group.dalton_enabled,
            ai_processing: group.ai_processing,
            course_names: rules.course_names,
            exam_limit: rules.exam_limit(group.group_type, group.limits_exams),
            holiday_region: holiday_region.as_ref().map(HolidayRegionDto::from),
            time_zone: group.time_zone,
            effective_permissions,
            course_setup: CourseSetup::of(group.done_course_setup, group.offers_course_choice),
            personalized: group.personalized,
            banned: group.banned,
            muted: standing == Standing::Muted,
            notifications: group.notifications,
        })
    }

    async fn memberships(&self, user_id: Uuid) -> AppResult<Vec<GroupRow>> {
        Ok(sqlx::query_as!(
            GroupRow,
            r#"SELECT g.id, g.name, g.owner_id, current.schedule_config,
                      school_days_from_today(g.id) AS "school_days!",
                      kept_days_of(g.group_type, g.kept_days) AS "kept_days!",
                      avatar.public_id AS "avatar_public_id?",
                      g.permissions, g.group_type AS "group_type: GroupType", g.dalton_enabled,
                      g.ai_processing, g.limits_exams, g.holiday_country, g.holiday_subdivision,
                      g.holiday_group, g.time_zone,
                      ur.role_id, ur.done_course_setup, ur.personalized, ur.notifications,
                      g.banned_at IS NOT NULL AS "banned!",
                      EXISTS (SELECT 1 FROM group_mutes m
                              WHERE m.tenant_id = g.id AND m.user_id = ur.user_id) AS "muted!",
                      EXISTS (SELECT 1 FROM courses c
                              JOIN subjects s ON s.id = c.subject_id
                              WHERE s.tenant_id = g.id AND s.category <> 'core')
                          AS "offers_course_choice!"
               FROM user_roles ur
               JOIN groups g ON g.id = ur.tenant_id
               JOIN timetables current
                   ON current.id = timetable_on(g.id, (now() AT TIME ZONE g.time_zone)::date)
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               WHERE ur.user_id = $1
               ORDER BY ur.assigned_at"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?)
    }

    /// Also serves superadmins looking at a group they are not a member of,
    /// which therefore is missing from their status list.
    pub async fn get_group(&self, tc: &TenantContext) -> AppResult<GroupSummaryDto> {
        let group = sqlx::query_as!(
            GroupRow,
            r#"SELECT g.id AS "id!", g.name AS "name!", g.owner_id AS "owner_id!",
                      current.schedule_config AS "schedule_config!",
                      school_days_from_today(g.id) AS "school_days!",
                      kept_days_of(g.group_type, g.kept_days) AS "kept_days!",
                      avatar.public_id AS "avatar_public_id?",
                      g.permissions AS "permissions!",
                      g.group_type AS "group_type!: GroupType", g.dalton_enabled AS "dalton_enabled!",
                      g.ai_processing AS "ai_processing!", g.limits_exams, g.holiday_country, g.holiday_subdivision,
                      g.holiday_group, g.time_zone AS "time_zone!",
                      $3::integer AS "role_id!",
                      COALESCE(ur.done_course_setup, false) AS "done_course_setup!",
                      COALESCE(ur.personalized, true) AS "personalized!",
                      COALESCE(ur.notifications, true) AS "notifications!",
                      g.banned_at IS NOT NULL AS "banned!",
                      EXISTS (SELECT 1 FROM group_mutes m
                              WHERE m.tenant_id = g.id AND m.user_id = $2) AS "muted!",
                      ur.user_id IS NOT NULL AND EXISTS (
                          SELECT 1 FROM courses c
                          JOIN subjects s ON s.id = c.subject_id
                          WHERE s.tenant_id = g.id AND s.category <> 'core'
                      ) AS "offers_course_choice!"
               FROM groups g
               JOIN timetables current
                   ON current.id = timetable_on(g.id, (now() AT TIME ZONE g.time_zone)::date)
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               LEFT JOIN user_roles ur ON ur.tenant_id = g.id AND ur.user_id = $2
               WHERE g.id = $1"#,
            tc.tenant_id,
            tc.user.user_id,
            tc.tenant_role.db_id_i32()
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(AppError::group_not_found)?;

        self.summary(group, tc.has_owner_rights())
    }

    pub async fn record_visit(&self, user_id: Uuid, group_id: Uuid) -> AppResult<()> {
        remember_visited_group(&self.db, user_id, group_id).await
    }

    pub async fn leave_group(&self, user_id: Uuid, group_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let owner_id = lock_group_owner(&mut tx, group_id).await?;

        if owner_id == user_id {
            return Err(AppError::forbidden("The owner cannot leave the group."));
        }

        let left = sqlx::query!(
            r#"DELETE FROM user_roles WHERE user_id = $1 AND tenant_id = $2"#,
            user_id,
            group_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        // A superadmin can reach a group without belonging to it.
        if left == 0 {
            return Err(AppError::bad_request("You are not a member of this group."));
        }

        drop_courses(&mut tx, user_id, group_id).await?;
        record_activity(
            &mut *tx,
            user_id,
            "group:leave",
            json!({ "groupId": group_id }),
        )
        .await?;

        publish(&mut *tx, Notice::membership(group_id, user_id)).await?;
        tx.commit().await?;

        Ok(())
    }

    /// An invite for one person. The one for several is the group's own, see
    /// `GroupAdminService::ensure_shared_invite`.
    pub async fn create_invite(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<InviteCreatedDto> {
        let mut tx = self.db.begin().await?;
        let invite = create_invite_for(&mut tx, tenant_id, user_id, client).await?;
        tx.commit().await?;

        Ok(InviteCreatedDto {
            token: invite.token.as_str().to_owned(),
        })
    }

    /// `owner_id` is the group's owner, as the tenant context read it.
    pub async fn list_members(
        &self,
        tenant_id: Uuid,
        owner_id: Uuid,
        caller: Caller,
    ) -> AppResult<Vec<GroupMemberDto>> {
        let rows = sqlx::query!(
            r#"SELECT ur.user_id, ur.assigned_at, ur.role_id, u.name AS "name!",
                      avatar.public_id AS "avatar_public_id?",
                      m.user_id IS NOT NULL AS "muted!"
               FROM user_roles ur
               JOIN users u ON u.id = ur.user_id
               LEFT JOIN assets avatar ON avatar.id = u.avatar_id
               LEFT JOIN group_mutes m ON m.tenant_id = ur.tenant_id AND m.user_id = ur.user_id
               WHERE ur.tenant_id = $1"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        let roles = rows
            .iter()
            .map(|r| role_from_db(r.role_id))
            .collect::<AppResult<Vec<_>>>()?;

        let caller_role = rows
            .iter()
            .zip(&roles)
            .find(|(r, _)| r.user_id == caller.user_id)
            .map(|(_, &role)| role);
        let actor = caller.resolve(owner_id, caller_role);

        let mut members: Vec<GroupMemberDto> = rows
            .into_iter()
            .zip(roles)
            .map(|(r, role)| {
                let target = Target {
                    user_id: r.user_id,
                    role: MemberRole::resolve(role, r.user_id == owner_id),
                };
                let can_mute = member_policy::ensure_can_mute(actor, target).is_ok();
                GroupMemberDto {
                    generated_name: r.name.clone(),
                    name: r.name,
                    avatar_url: r
                        .avatar_public_id
                        .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
                    role: target.role,
                    user_id: r.user_id,
                    joined_at: r.assigned_at,
                    assignable_roles: member_policy::assignable_roles(actor, target),
                    can_remove: member_policy::ensure_can_remove(actor, target).is_ok(),
                    muted: can_mute.then_some(r.muted),
                    can_mute,
                }
            })
            .collect();

        members.sort_by(|a, b| {
            a.role
                .cmp(&b.role)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        Ok(members)
    }

    /// The invite behind `token` while it still opens, with what its preview
    /// shows. Every reader of an invite goes through here, so the link page
    /// and its event stream agree on when a link stops working.
    pub async fn find_open_invite(
        &self,
        token: &InviteToken,
        viewer_id: Option<Uuid>,
    ) -> AppResult<Option<OpenInvite>> {
        let invite = sqlx::query_as!(
            OpenInvite,
            r#"SELECT g.id AS group_id,
                      g.name AS group_name,
                      avatar.public_id AS "avatar_public_id?",
                      (SELECT COUNT(*) FROM user_roles WHERE tenant_id = g.id) AS "member_count!",
                      EXISTS (
                          SELECT 1 FROM user_roles WHERE tenant_id = g.id AND user_id = $2
                      ) AS "viewer_is_member!",
                      gi.expires_at
               FROM group_invites gi
               JOIN groups g ON g.id = gi.tenant_id
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               WHERE gi.token = $1 AND gi.expires_at > now() AND gi.used_at IS NULL AND gi.revoked_at IS NULL
                 AND g.banned_at IS NULL"#,
            token.as_str(),
            viewer_id
        )
        .fetch_optional(&self.db)
        .await?;

        Ok(invite)
    }

    /// `viewer_id` lets an existing member skip the join prompt; the group id is
    /// only revealed to members so the preview stays anonymous for everyone else.
    pub async fn get_invite(
        &self,
        token: &InviteToken,
        viewer_id: Option<Uuid>,
    ) -> AppResult<InvitePreviewDto> {
        let invite = self
            .find_open_invite(token, viewer_id)
            .await?
            .ok_or(AppError::InvalidInvite)?;

        Ok(InvitePreviewDto {
            group_name: invite.group_name,
            avatar_url: invite
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
            member_count: invite.member_count,
            already_member: invite.viewer_is_member,
            group_id: invite.viewer_is_member.then_some(invite.group_id),
        })
    }

    /// What messengers show under the link. Their request says nothing about
    /// who reads the chat, so the text is in the language of whoever created
    /// the invite.
    pub async fn get_link_preview(&self, token: &InviteToken) -> AppResult<LinkPreview> {
        let invite = self
            .find_open_invite(token, None)
            .await?
            .ok_or(AppError::InvalidInvite)?;
        let language = sqlx::query_scalar!(
            r#"SELECT u.preferences->>'language' AS language
               FROM group_invites gi
               JOIN users u ON u.id = gi.created_by
               WHERE gi.token = $1"#,
            token.as_str()
        )
        .fetch_optional(&self.db)
        .await?
        .flatten();

        Ok(LinkPreview {
            title: invite.group_name,
            description: invitation(Locale::from_stored(language.as_deref())).to_owned(),
            picture_url: invite
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::LinkPreview)),
        })
    }

    pub async fn accept_invite(
        &self,
        params: AcceptInviteParams<'_>,
    ) -> AppResult<InviteAcceptedDto> {
        let AcceptInviteParams {
            user_id,
            token,
            client,
        } = params;

        let mut tx = self.db.begin().await?;

        // An existing member must not take up one of the invite's uses. A
        // banned group's invites stay valid but admit nobody until the ban is
        // lifted. The updated row stays locked, so a class joining at once
        // never gets past `max_uses`.
        let invite = sqlx::query!(
            r#"UPDATE group_invites gi
               SET use_count = gi.use_count + 1,
                   used_at = CASE WHEN gi.use_count + 1 >= gi.max_uses THEN now() END,
                   used_by = CASE WHEN gi.max_uses = 1 THEN $2::uuid END
               WHERE gi.token = $1 AND gi.expires_at > now() AND gi.used_at IS NULL AND gi.revoked_at IS NULL
                 AND NOT EXISTS (SELECT 1 FROM groups g WHERE g.id = gi.tenant_id AND g.banned_at IS NOT NULL)
                 AND NOT EXISTS (
                     SELECT 1 FROM user_roles ur WHERE ur.tenant_id = gi.tenant_id AND ur.user_id = $2
                 )
               RETURNING gi.id, gi.tenant_id"#,
            token.as_str(),
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?;

        let Some(row) = invite else {
            tx.rollback().await?;
            return self.resolve_unaccepted_invite(token, user_id).await;
        };
        let (invite_id, group_id) = (row.id, row.tenant_id);

        let ban = sqlx::query!(
            "SELECT id FROM group_bans WHERE tenant_id = $1 AND user_id = $2",
            group_id,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?;

        if ban.is_some() {
            return Err(AppError::BannedFromGroup);
        }

        // Joining twice keeps the existing membership and its role.
        let joined = sqlx::query!(
            r#"INSERT INTO user_roles (user_id, role_id, tenant_id) VALUES ($1, $2, $3)
               ON CONFLICT (user_id, tenant_id) WHERE tenant_id IS NOT NULL DO NOTHING"#,
            user_id,
            Role::User.db_id_i32(),
            group_id
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        // The same user joined in another request while this one waited for
        // the invite, so this one gives its use back.
        if joined == 0 {
            tx.rollback().await?;
            return Ok(InviteAcceptedDto {
                group_id,
                already_member: true,
            });
        }

        // The token is a bearer credential and stays out of the log.
        SecurityEvent::new(SecurityEventKind::InviteAccepted)
            .user(user_id)
            .actor(user_id)
            .tenant(group_id)
            .client(client)
            .metadata(json!({ "inviteId": invite_id }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, Notice::membership(group_id, user_id)).await?;
        tx.commit().await?;

        Ok(InviteAcceptedDto {
            group_id,
            already_member: false,
        })
    }

    /// Distinguishes "already a member" from an invalid token after the
    /// consuming update matched nothing.
    async fn resolve_unaccepted_invite(
        &self,
        token: &InviteToken,
        user_id: Uuid,
    ) -> AppResult<InviteAcceptedDto> {
        let membership = sqlx::query!(
            r#"SELECT gi.tenant_id
               FROM group_invites gi
               JOIN user_roles ur ON ur.tenant_id = gi.tenant_id AND ur.user_id = $2
               WHERE gi.token = $1 AND gi.expires_at > now() AND gi.used_at IS NULL AND gi.revoked_at IS NULL"#,
            token.as_str(),
            user_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or(AppError::InvalidInvite)?;

        Ok(InviteAcceptedDto {
            group_id: membership.tenant_id,
            already_member: true,
        })
    }
}
