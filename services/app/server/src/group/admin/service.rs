use crate::{
    assets::service::{AssetPurpose, claim},
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        group_type::{CourseType, GroupType, SubjectCategory, resolve_course_type},
        names::DisplayName,
        open_holidays::HolidayRegion,
        permission::{GroupPermissions, Permission},
        role::{MemberRole, Role},
        school_week::{AbWeek, AbWeeks, SchoolDays, is_weekday},
        wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    group::{
        dto::{
            BannedMemberDto, GroupInviteDto, ReplaceScheduleDto, ScheduleConfigDto,
            ScheduleLessonDto, ScheduleSubDto, ScheduleTimesDto,
        },
        invite_token::InviteToken,
        member_policy::{self, Actor, Caller, Target},
        service::{INVITE_TTL, lock_group_owner, role_from_db},
    },
    holidays::dto::HolidayRegionDto,
    realtime::event::{AccountTopic, AdminTopic, GroupTopic, Notice, publish},
    schedule::{
        dto::{CourseDto, SubjectDto, SubstitutionDto},
        timetable::monday_of,
    },
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::{DateTime, Days, NaiveDate, NaiveTime, Utc};
use serde::Serialize;
use serde_json::json;
use sqlx::{PgConnection, PgExecutor, PgPool};
use std::collections::{BTreeMap, HashSet};
use uuid::Uuid;

const SUBJECT_NAME_TAKEN: &str = "A subject with this name already exists.";
const COURSE_NAME_TAKEN: &str = "A course with this name already exists.";
const LESSON_OUTSIDE_WEEK: &str = "Every lesson must fit within the configured school week.";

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

/// Lessons split into one array per column, so the whole schedule is written
/// with a single `UNNEST` statement instead of one round-trip per lesson.
struct LessonColumns {
    ids: Vec<Uuid>,
    days: Vec<i32>,
    slots: Vec<i32>,
    durations: Vec<i32>,
    rooms: Vec<Option<String>>,
    subject_ids: Vec<Option<Uuid>>,
    course_ids: Vec<Option<Uuid>>,
    is_dalton: Vec<bool>,
    ab_weeks: Vec<Option<&'static str>>,
    /// Whether the lesson was sent with its week, even if none.
    has_ab_week: Vec<bool>,
}

impl From<Vec<ScheduleLessonDto>> for LessonColumns {
    fn from(lessons: Vec<ScheduleLessonDto>) -> Self {
        let n = lessons.len();
        let mut columns = Self {
            ids: Vec::with_capacity(n),
            days: Vec::with_capacity(n),
            slots: Vec::with_capacity(n),
            durations: Vec::with_capacity(n),
            rooms: Vec::with_capacity(n),
            subject_ids: Vec::with_capacity(n),
            course_ids: Vec::with_capacity(n),
            is_dalton: Vec::with_capacity(n),
            ab_weeks: Vec::with_capacity(n),
            has_ab_week: Vec::with_capacity(n),
        };

        for lesson in lessons {
            columns.ids.push(lesson.id.unwrap_or_else(Uuid::new_v4));
            columns.days.push(lesson.day);
            columns.slots.push(lesson.slot);
            columns.durations.push(lesson.duration);
            columns.rooms.push(
                lesson
                    .room
                    .map(|room| room.trim().to_owned())
                    .filter(|room| !room.is_empty()),
            );
            columns.subject_ids.push(lesson.subject_id);
            columns.course_ids.push(lesson.course_id);
            columns.is_dalton.push(lesson.is_dalton);
            columns
                .ab_weeks
                .push(lesson.ab_week.flatten().map(AbWeek::as_str));
            columns.has_ab_week.push(lesson.ab_week.is_some());
        }

        columns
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
    pub school_days: Option<SchoolDays>,
    /// `Some(None)` forgets where the group is.
    pub holiday_region: Option<Option<HolidayRegion>>,
}

pub struct GroupAdminService {
    db: PgPool,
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

const MAX_SCHEDULE_TEXT_CHARS: usize = 100;

/// Blank text changes nothing, so it is stored as no change at all.
fn non_blank(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

/// Whether a room or subject typed into the schedule is more than it can show:
/// too long once trimmed, or holding control characters (Postgres rejects NUL).
fn unfit_schedule_text(text: Option<&str>) -> bool {
    text.map(str::trim).is_some_and(|t| {
        t.chars().count() > MAX_SCHEDULE_TEXT_CHARS || t.chars().any(char::is_control)
    })
}

/// Bounds the free-form parts of a substitution to what the schedule can show,
/// and rejects one that would leave the lesson as it is.
fn validate_schedule_sub(dto: ScheduleSubDto) -> AppResult<ScheduleSubDto> {
    let dto = ScheduleSubDto {
        subject: non_blank(dto.subject),
        room: non_blank(dto.room),
        ..dto
    };

    if dto.day.is_some_and(|day| !is_weekday(day))
        || dto.slot.is_some_and(|slot| slot < 1)
        || dto.duration.is_some_and(|duration| duration < 1)
        || unfit_schedule_text(dto.subject.as_deref())
        || unfit_schedule_text(dto.room.as_deref())
    {
        return Err(AppError::bad_request(
            "The substitution does not fit the school week or its texts are too long.",
        ));
    }

    let changes_nothing = dto.cancelled != Some(true)
        && dto.day.is_none()
        && dto.slot.is_none()
        && dto.duration.is_none()
        && dto.subject.is_none()
        && dto.room.is_none();
    if changes_nothing {
        return Err(AppError::bad_request(
            "The substitution does not change the lesson.",
        ));
    }

    Ok(dto)
}

/// Every break, on every day, follows one of the configured slots and lasts
/// between 1 and 180 minutes; only weekdays can have breaks of their own.
fn validate_schedule_config(config: &ScheduleConfigDto) -> AppResult<()> {
    if NaiveTime::parse_from_str(&config.start_time, "%H:%M").is_err() {
        return Err(AppError::bad_request(
            "Start time must use the HH:MM format.",
        ));
    }

    if !(1..=15).contains(&config.total_slots) {
        return Err(AppError::bad_request(
            "The schedule must contain between 1 and 15 slots.",
        ));
    }

    if !(10..=120).contains(&config.lesson_duration_mins) {
        return Err(AppError::bad_request(
            "Lesson duration must be between 10 and 120 minutes.",
        ));
    }

    validate_breaks(config)
}

fn stored_schedule_config(config: &ScheduleConfigDto) -> AppResult<serde_json::Value> {
    serde_json::to_value(config)
        .map_err(|_| AppError::internal("Failed to serialize the schedule configuration."))
}

fn validate_breaks(config: &ScheduleConfigDto) -> AppResult<()> {
    let invalid = |breaks: &BTreeMap<i32, i32>| {
        breaks.iter().any(|(slot, duration)| {
            !(1..=config.total_slots).contains(slot) || !(1..=180).contains(duration)
        })
    };

    if invalid(&config.breaks)
        || config
            .day_breaks
            .iter()
            .any(|(day, breaks)| !is_weekday(*day) || invalid(breaks))
    {
        return Err(AppError::bad_request(
            "Breaks must belong to a valid slot and last between 1 and 180 minutes.",
        ));
    }

    Ok(())
}

/// Dalton stands in for a subject in the schedule, so a Dalton lesson cannot
/// point at a real subject or course as well.
fn validate_dalton_lesson(
    is_dalton: bool,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
) -> AppResult<()> {
    if is_dalton && (subject_id.is_some() || course_id.is_some()) {
        return Err(AppError::bad_request(
            "A Dalton lesson cannot belong to a subject or course.",
        ));
    }

    Ok(())
}

/// Whether this week or the next has other lessons now. A change further ahead,
/// such as after the next holidays, is no news yet.
fn ab_weeks_change_soon(
    previous: Option<&AbWeeks>,
    current: Option<&AbWeeks>,
    today: NaiveDate,
) -> bool {
    let this_monday = monday_of(today);
    [this_monday, this_monday + Days::new(7)]
        .into_iter()
        .any(|monday| {
            let week_in = |weeks: Option<&AbWeeks>| weeks.map(|weeks| weeks.week_of(monday));
            week_in(previous) != week_in(current)
        })
}

/// The courses to tell about changed A and B weeks: those with a lesson that
/// takes place in only one of them.
async fn courses_moved_by_ab_weeks(
    db: &mut PgConnection,
    tenant_id: Uuid,
    previous: Option<serde_json::Value>,
    current: Option<serde_json::Value>,
    today: NaiveDate,
) -> AppResult<Vec<Option<Vec<Uuid>>>> {
    let [previous, current] = [previous, current].map(|weeks| weeks.and_then(AbWeeks::from_stored));
    if !ab_weeks_change_soon(previous.as_ref(), current.as_ref(), today) {
        return Ok(Vec::new());
    }

    Ok(sqlx::query_scalar!(
        r#"SELECT lesson_push_courses(tenant_id, subject_id, course_id) AS "courses?"
           FROM schedules WHERE tenant_id = $1 AND ab_week IS NOT NULL"#,
        tenant_id
    )
    .fetch_all(db)
    .await?)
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

    async fn ensure_dalton_enabled(&self, tenant_id: Uuid) -> AppResult<()> {
        let enabled = sqlx::query_scalar!(
            r#"SELECT dalton_enabled FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found"))?;

        if enabled {
            Ok(())
        } else {
            Err(AppError::bad_request(
                "Dalton is not enabled for this group.",
            ))
        }
    }

    /// Ensures every lesson only points at subjects and courses of this group,
    /// and that a lesson's course really belongs to its subject.
    async fn validate_lesson_references(
        &self,
        tenant_id: Uuid,
        lessons: &[(Option<Uuid>, Option<Uuid>)],
    ) -> AppResult<()> {
        let subject_ids: Vec<Uuid> = lessons
            .iter()
            .filter_map(|(subject_id, _)| *subject_id)
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();

        if !subject_ids.is_empty() {
            let known = sqlx::query_scalar!(
                r#"SELECT COUNT(*) FROM subjects WHERE tenant_id = $1 AND id = ANY($2)"#,
                tenant_id,
                &subject_ids
            )
            .fetch_one(&self.db)
            .await?
            .unwrap_or(0);

            if known != subject_ids.len() as i64 {
                return Err(AppError::bad_request(
                    "A lesson references a subject outside this group.",
                ));
            }
        }

        let course_ids: Vec<Uuid> = lessons
            .iter()
            .filter_map(|(_, course_id)| *course_id)
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();

        if course_ids.is_empty() {
            return Ok(());
        }

        let course_subjects: std::collections::HashMap<Uuid, Uuid> = sqlx::query!(
            r#"SELECT id, subject_id FROM courses WHERE tenant_id = $1 AND id = ANY($2)"#,
            tenant_id,
            &course_ids
        )
        .fetch_all(&self.db)
        .await?
        .into_iter()
        .map(|row| (row.id, row.subject_id))
        .collect();

        for (subject_id, course_id) in lessons {
            let Some(course_id) = course_id else { continue };

            let Some(course_subject) = course_subjects.get(course_id) else {
                return Err(AppError::bad_request(
                    "A lesson references a course outside this group.",
                ));
            };

            if subject_id.is_some_and(|subject_id| subject_id != *course_subject) {
                return Err(AppError::bad_request(
                    "A lesson references a course that belongs to a different subject.",
                ));
            }
        }

        Ok(())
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
        sqlx::query!(
            r#"UPDATE groups
               SET dalton_enabled = COALESCE($2, dalton_enabled),
                   group_type = COALESCE($3, group_type),
                   holiday_country = CASE WHEN $4 THEN $5 ELSE holiday_country END,
                   holiday_subdivision = CASE WHEN $4 THEN $6 ELSE holiday_subdivision END,
                   holiday_group = CASE WHEN $4 THEN $7 ELSE holiday_group END,
                   name = COALESCE($8, name),
                   avatar_id = CASE WHEN $9 THEN $10 ELSE avatar_id END,
                   ai_processing = COALESCE($11, ai_processing),
                   school_days = COALESCE($12, school_days)
               WHERE id = $1"#,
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
            school_days.as_ref().map(SchoolDays::as_slice),
        )
        .execute(&mut *tx)
        .await?;

        // The pseudo-subject disappears with the setting, so its lessons
        // cannot outlive it. Dalton subject flags stay for a re-enable.
        if dalton_enabled == Some(false) {
            let removed = sqlx::query!(
                r#"DELETE FROM schedules WHERE tenant_id = $1 AND is_dalton"#,
                tenant_id
            )
            .execute(&mut *tx)
            .await?;
            if removed.rows_affected() > 0 {
                crate::push::schedule(&mut tx, tenant_id, user_id, [None]).await?;
            }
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
        let subject = sqlx::query!(
            r#"SELECT name,
                      EXISTS (SELECT 1 FROM schedules WHERE subject_id = s.id)
                          OR EXISTS (SELECT 1 FROM courses WHERE subject_id = s.id) AS "referenced!"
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

    pub async fn replace_schedule(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ReplaceScheduleDto,
    ) -> AppResult<()> {
        validate_schedule_config(&dto.schedule_config)?;

        if dto.lessons.len() > 250 {
            return Err(AppError::bad_request(
                "A schedule may not contain more than 250 lessons.",
            ));
        }

        let mut lesson_ids = HashSet::new();
        let mut references = Vec::with_capacity(dto.lessons.len());
        let mut has_dalton = false;

        for lesson in &dto.lessons {
            if lesson.slot < 1 || lesson.duration < 1 {
                return Err(AppError::bad_request(LESSON_OUTSIDE_WEEK));
            }

            let end_slot = lesson
                .slot
                .checked_add(lesson.duration - 1)
                .ok_or_else(|| AppError::bad_request(LESSON_OUTSIDE_WEEK))?;

            if end_slot > dto.schedule_config.total_slots {
                return Err(AppError::bad_request(LESSON_OUTSIDE_WEEK));
            }

            if unfit_schedule_text(lesson.room.as_deref()) {
                return Err(AppError::bad_request(
                    "Room names may not exceed 100 characters or contain control characters.",
                ));
            }

            if let Some(id) = lesson.id
                && !lesson_ids.insert(id)
            {
                return Err(AppError::bad_request(
                    "Duplicate lesson IDs are not allowed.",
                ));
            }

            validate_dalton_lesson(lesson.is_dalton, lesson.subject_id, lesson.course_id)?;
            has_dalton |= lesson.is_dalton;

            references.push((lesson.subject_id, lesson.course_id));
        }

        if has_dalton {
            self.ensure_dalton_enabled(tenant_id).await?;
        }

        let lesson_ids: Vec<_> = lesson_ids.into_iter().collect();
        if !lesson_ids.is_empty() {
            let existing_count = sqlx::query_scalar!(
                r#"SELECT COUNT(*) FROM schedules WHERE tenant_id = $1 AND id = ANY($2)"#,
                tenant_id,
                &lesson_ids
            )
            .fetch_one(&self.db)
            .await?
            .unwrap_or(0);

            if existing_count != lesson_ids.len() as i64 {
                return Err(AppError::bad_request(
                    "An existing lesson does not belong to this group.",
                ));
            }
        }

        self.validate_lesson_references(tenant_id, &references)
            .await?;

        let schedule_config = stored_schedule_config(&dto.schedule_config)?;
        let lessons = LessonColumns::from(dto.lessons);

        let mut tx = self.db.begin().await?;

        let week = sqlx::query!(
            r#"UPDATE groups
               SET schedule_config = $1, school_days = COALESCE($3, school_days),
                   ab_weeks = CASE WHEN $4 THEN $5 ELSE ab_weeks END
               WHERE id = $2
               RETURNING new.school_days AS "school_days!",
                         (old.schedule_config, old.school_days)
                         IS DISTINCT FROM (new.schedule_config, new.school_days) AS "changed!",
                         old.ab_weeks AS "previous_ab_weeks?", new.ab_weeks AS "ab_weeks?",
                         (now() AT TIME ZONE time_zone)::date AS "today!""#,
            schedule_config,
            tenant_id,
            dto.school_days.as_ref().map(SchoolDays::as_slice),
            dto.ab_weeks.is_some(),
            dto.ab_weeks.flatten().map(|weeks| json!(weeks))
        )
        .fetch_one(&mut *tx)
        .await?;
        let school_days = SchoolDays::from_stored(week.school_days);
        if !lessons.days.iter().all(|day| school_days.contains(*day)) {
            return Err(AppError::bad_request(LESSON_OUTSIDE_WEEK));
        }

        // Lessons are synced instead of deleted and re-created: substitutions
        // cascade from their lesson, so only lessons that really left the
        // schedule may take theirs with them. Those on other days were never
        // part of what was edited and stay for when their day is back.
        let removed = sqlx::query_scalar!(
            r#"DELETE FROM schedules
               WHERE tenant_id = $1 AND NOT (id = ANY($2)) AND day = ANY($3)
               RETURNING lesson_push_courses(tenant_id, subject_id, course_id) AS "courses?""#,
            tenant_id,
            &lessons.ids,
            school_days.as_slice()
        )
        .fetch_all(&mut *tx)
        .await?;

        // While A and B weeks are off, nobody sees what a lesson has of them,
        // so saving it changes nothing about that.
        let changed = sqlx::query!(
            r#"INSERT INTO schedules (id, tenant_id, day, slot, duration, room, subject_id, course_id, is_dalton, ab_week)
               SELECT t.id, $1, t.day, t.slot, t.duration, t.room, t.subject_id, t.course_id, t.is_dalton,
                      CASE WHEN $12 AND t.has_ab_week THEN t.ab_week ELSE stored.ab_week END
               FROM UNNEST($2::uuid[], $3::int4[], $4::int4[], $5::int4[], $6::text[], $7::uuid[], $8::uuid[], $9::bool[],
                           $10::text[], $11::bool[])
                    AS t(id, day, slot, duration, room, subject_id, course_id, is_dalton, ab_week, has_ab_week)
               LEFT JOIN schedules stored ON stored.id = t.id AND stored.tenant_id = $1
               ON CONFLICT (id) DO UPDATE SET
                 day = EXCLUDED.day,
                 slot = EXCLUDED.slot,
                 duration = EXCLUDED.duration,
                 room = EXCLUDED.room,
                 subject_id = EXCLUDED.subject_id,
                 course_id = EXCLUDED.course_id,
                 is_dalton = EXCLUDED.is_dalton,
                 ab_week = EXCLUDED.ab_week
               WHERE schedules.tenant_id = EXCLUDED.tenant_id
                 AND (schedules.day, schedules.slot, schedules.duration, schedules.room,
                      schedules.subject_id, schedules.course_id, schedules.is_dalton, schedules.ab_week)
                     IS DISTINCT FROM
                     (EXCLUDED.day, EXCLUDED.slot, EXCLUDED.duration, EXCLUDED.room,
                      EXCLUDED.subject_id, EXCLUDED.course_id, EXCLUDED.is_dalton, EXCLUDED.ab_week)
               RETURNING CASE WHEN old.id IS NULL THEN ARRAY[]::uuid[]
                              ELSE lesson_push_courses(old.tenant_id, old.subject_id, old.course_id)
                         END AS "previous?",
                         lesson_push_courses(new.tenant_id, new.subject_id, new.course_id) AS "current?""#,
            tenant_id,
            &lessons.ids,
            &lessons.days,
            &lessons.slots,
            &lessons.durations,
            &lessons.rooms as &[Option<String>],
            &lessons.subject_ids as &[Option<Uuid>],
            &lessons.course_ids as &[Option<Uuid>],
            &lessons.is_dalton,
            &lessons.ab_weeks as &[Option<&str>],
            &lessons.has_ab_week,
            week.ab_weeks.is_some()
        )
        .fetch_all(&mut *tx)
        .await?;

        let affected = removed
            .into_iter()
            .chain(
                changed
                    .into_iter()
                    .flat_map(|lesson| [lesson.previous, lesson.current]),
            )
            .chain(week.changed.then_some(None))
            .chain(
                courses_moved_by_ab_weeks(
                    &mut tx,
                    tenant_id,
                    week.previous_ab_weeks,
                    week.ab_weeks,
                    week.today,
                )
                .await?,
            );
        crate::push::schedule(&mut tx, tenant_id, user_id, affected).await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:schedule:replace', $2)"#,
            user_id,
            json!({ "tenantId": tenant_id })
        )
        .execute(&mut *tx)
        .await?;

        // The day's layout is part of the group's settings.
        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Schedule),
                Notice::group(tenant_id, GroupTopic::Settings),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    /// Refused as soon as there are lessons, which another admin may just
    /// have saved: they have to fit the times. Without any, nobody has a
    /// schedule to be notified about.
    pub async fn save_schedule_times(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ScheduleTimesDto,
    ) -> AppResult<()> {
        validate_schedule_config(&dto.schedule_config)?;
        let schedule_config = stored_schedule_config(&dto.schedule_config)?;

        let mut tx = self.db.begin().await?;

        let saved = sqlx::query!(
            r#"UPDATE groups
               SET schedule_config = $1, school_days = $2,
                   ab_weeks = CASE WHEN $4 THEN $5 ELSE ab_weeks END
               WHERE id = $3 AND NOT EXISTS (SELECT 1 FROM schedules WHERE tenant_id = $3)"#,
            schedule_config,
            dto.school_days.as_slice(),
            tenant_id,
            dto.ab_weeks.is_some(),
            dto.ab_weeks.flatten().map(|weeks| json!(weeks))
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if saved == 0 {
            return Err(AppError::bad_request(
                "The group has lessons, which its times are saved with.",
            ));
        }

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:schedule:times', $2)"#,
            user_id,
            json!({ "tenantId": tenant_id })
        )
        .execute(&mut *tx)
        .await?;

        // The A and B weeks are part of the schedule, the rest of the settings.
        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Schedule),
                Notice::group(tenant_id, GroupTopic::Settings),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn save_ab_weeks(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        ab_weeks: Option<AbWeeks>,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let saved = sqlx::query!(
            r#"UPDATE groups SET ab_weeks = $2 WHERE id = $1
               RETURNING old.ab_weeks AS "previous?", new.ab_weeks AS "current?",
                         (now() AT TIME ZONE time_zone)::date AS "today!""#,
            tenant_id,
            ab_weeks.map(|weeks| json!(weeks))
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Group not found"))?;

        let moved = courses_moved_by_ab_weeks(
            &mut tx,
            tenant_id,
            saved.previous,
            saved.current,
            saved.today,
        )
        .await?;
        crate::push::schedule(&mut tx, tenant_id, user_id, moved).await?;

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta)
               VALUES ($1, 'group-admin:schedule:ab-weeks', $2)"#,
            user_id,
            json!({ "tenantId": tenant_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Gives the lesson its change for one week, replacing the one it had
    /// that week, so a lesson never shows up more than once on the schedule.
    pub async fn save_schedule_sub(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: ScheduleSubDto,
    ) -> AppResult<SubstitutionDto> {
        let dto = validate_schedule_sub(dto)?;
        let lesson_courses = self
            .validate_sub_target(tenant_id, dto.lesson_id, dto.course_id)
            .await?;

        let day_str = dto.day.map(|d| d.to_string());

        let mut tx = self.db.begin().await?;

        // The conflict guard keeps a change of another group untouched, even
        // though the lesson was already checked to belong to this one.
        let row = sqlx::query!(
            r#"INSERT INTO schedule_subs
                (tenant_id, lesson_id, week_start, course_id, day, slot, duration, subject, room, cancelled)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
               ON CONFLICT (lesson_id, week_start) DO UPDATE SET
                 course_id = EXCLUDED.course_id,
                 day = EXCLUDED.day,
                 slot = EXCLUDED.slot,
                 duration = EXCLUDED.duration,
                 subject = EXCLUDED.subject,
                 room = EXCLUDED.room,
                 cancelled = EXCLUDED.cancelled
               WHERE schedule_subs.tenant_id = EXCLUDED.tenant_id
               RETURNING id, cancelled, created_at, old.id IS NULL AS "created!",
                   old.course_id AS "previous?",
                   (old.course_id, old.day, old.slot, old.duration, old.subject, old.room, old.cancelled)
                   IS DISTINCT FROM
                   (new.course_id, new.day, new.slot, new.duration, new.subject, new.room, new.cancelled)
                   AS "changed!""#,
            tenant_id,
            dto.lesson_id,
            dto.week_start.monday(),
            dto.course_id,
            day_str.as_deref(),
            dto.slot,
            dto.duration,
            dto.subject,
            dto.room,
            dto.cancelled.unwrap_or(false)
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Lesson not found"))?;

        if row.changed {
            let previous = if row.created {
                dto.course_id
            } else {
                row.previous
            };
            let courses = match (previous, dto.course_id) {
                (Some(before), Some(after)) => Some(vec![before, after]),
                _ => lesson_courses,
            };
            let lesson = crate::push::LessonWeek {
                lesson: dto.lesson_id,
                week_start: dto.week_start.monday(),
            };
            crate::push::lesson_change(&mut tx, tenant_id, user_id, courses, lesson).await?;
        }

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
            user_id,
            if row.created {
                "schedule:sub:create"
            } else {
                "schedule:sub:update"
            },
            json!({ "lessonId": dto.lesson_id, "weekStart": dto.week_start, "courseId": dto.course_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
        tx.commit().await?;

        Ok(SubstitutionDto {
            id: row.id,
            lesson_id: dto.lesson_id,
            course_id: dto.course_id,
            week_start: dto.week_start.monday(),
            day: dto.day,
            slot: dto.slot,
            duration: dto.duration,
            subject: dto.subject,
            room: dto.room,
            cancelled: row.cancelled,
            created_at: row.created_at,
        })
    }

    /// A substitution may only target a lesson of this group, and a course
    /// only when that lesson is taught to it: either the lesson belongs to the
    /// course itself or the course is one of the lesson's subject.
    async fn validate_sub_target(
        &self,
        tenant_id: Uuid,
        lesson_id: Uuid,
        course_id: Option<Uuid>,
    ) -> AppResult<Option<Vec<Uuid>>> {
        let target = sqlx::query!(
            r#"SELECT s.subject_id, s.course_id AS lesson_course_id,
                      lesson_push_courses(s.tenant_id, s.subject_id, s.course_id) AS "courses?",
                      c.subject_id AS "course_subject_id?"
               FROM schedules s
               LEFT JOIN courses c ON c.id = $3 AND c.tenant_id = s.tenant_id
               WHERE s.id = $1 AND s.tenant_id = $2"#,
            lesson_id,
            tenant_id,
            course_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Lesson not found"))?;

        let Some(course_id) = course_id else {
            return Ok(target.courses);
        };

        let course_fits = match target.lesson_course_id {
            Some(lesson_course_id) => lesson_course_id == course_id,
            None => target
                .course_subject_id
                .is_some_and(|course_subject| target.subject_id == Some(course_subject)),
        };

        if course_fits {
            Ok(target.courses)
        } else {
            Err(AppError::bad_request(
                "The course does not take part in this lesson.",
            ))
        }
    }

    pub async fn delete_schedule_sub(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let removed = sqlx::query!(
            r#"DELETE FROM schedule_subs sub USING schedules lesson
               WHERE sub.id = $1 AND sub.tenant_id = $2
                 AND lesson.id = sub.lesson_id AND lesson.tenant_id = sub.tenant_id
               RETURNING sub.lesson_id, sub.week_start,
                         lesson_push_courses(lesson.tenant_id, lesson.subject_id,
                            COALESCE(sub.course_id, lesson.course_id)) AS "courses?""#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Substitution not found"))?;

        let lesson = crate::push::LessonWeek {
            lesson: removed.lesson_id,
            week_start: removed.week_start,
        };
        crate::push::lesson_change(&mut tx, tenant_id, user_id, removed.courses, lesson).await?;
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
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

        // Deleting the course also removes its lessons and enrollments.
        // Select the audience in the same snapshot, before both disappear.
        let rows = sqlx::query!(
            r#"WITH affected AS (
                 INSERT INTO push_deliveries (session_id, tenant_id)
                 SELECT d.session_id, m.tenant_id
                 FROM user_roles m JOIN push_devices d ON d.user_id = m.user_id
                 WHERE m.tenant_id = $2 AND m.user_id <> $3
                   AND d.renewed_at > now() - interval '30 days'
                   AND receives_push(m, ARRAY[$1::uuid])
                   AND (EXISTS (SELECT FROM schedules WHERE tenant_id = $2 AND course_id = $1)
                        OR EXISTS (SELECT FROM schedule_subs WHERE tenant_id = $2 AND course_id = $1))
               )
               DELETE FROM courses WHERE id = $1 AND tenant_id = $2"#,
            course_id,
            tenant_id,
            user_id
        )
        .execute(&mut *tx)
        .await?;
        if rows.rows_affected() == 0 {
            return Err(AppError::not_found("Course not found"));
        }

        sqlx::query!(
            r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
            user_id,
            "group-admin:course:delete",
            json!({ "courseId": course_id })
        )
        .execute(&mut *tx)
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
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
    use crate::common::school_week::WeekStart;

    #[test]
    fn every_membership_change_reaches_the_admin_area() {
        let notices = membership_changed(Uuid::nil(), Uuid::nil());

        assert!(notices.contains(&Notice::admin(AdminTopic::Users)));
        assert!(notices.contains(&Notice::admin(AdminTopic::Groups)));
    }

    #[test]
    fn only_changed_a_and_b_weeks_of_this_and_the_next_week_are_news() {
        let weeks = |json: &str| AbWeeks::from_stored(serde_json::from_str(json).unwrap());
        let known = weeks(r#"[{"from":"2026-11-02","week":"A"}]"#);
        // A Wednesday in a B week.
        let today = "2026-11-11".parse().unwrap();
        let changes_soon = |current: Option<AbWeeks>| {
            ab_weeks_change_soon(known.as_ref(), current.as_ref(), today)
        };

        assert!(!changes_soon(known.clone()));
        assert!(changes_soon(weeks(r#"[{"from":"2026-11-09","week":"A"}]"#)));
        assert!(changes_soon(None));
        assert!(changes_soon(weeks(
            r#"[{"from":"2026-11-02","week":"A"},{"from":"2026-11-16","week":"B"}]"#
        )));
        assert!(!changes_soon(weeks(
            r#"[{"from":"2026-11-02","week":"A"},{"from":"2027-01-11","week":"A"}]"#
        )));
    }

    #[test]
    fn dalton_lessons_cannot_point_at_a_subject_or_course() {
        let id = Some(Uuid::nil());

        assert!(validate_dalton_lesson(true, None, None).is_ok());
        assert!(validate_dalton_lesson(true, id, None).is_err());
        assert!(validate_dalton_lesson(true, None, id).is_err());
        assert!(validate_dalton_lesson(false, id, id).is_ok());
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

    fn sub(day: Option<i32>, room: Option<&str>) -> ScheduleSubDto {
        ScheduleSubDto {
            lesson_id: Uuid::nil(),
            week_start: chrono::NaiveDate::from_ymd_opt(2026, 10, 5)
                .and_then(|monday| WeekStart::try_from(monday).ok())
                .unwrap(),
            course_id: None,
            day,
            slot: Some(1),
            duration: Some(1),
            subject: None,
            room: room.map(str::to_owned),
            cancelled: None,
        }
    }

    fn config(breaks: &[(i32, i32)], day_breaks: &[(i32, &[(i32, i32)])]) -> ScheduleConfigDto {
        ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 6,
            lesson_duration_mins: 45,
            breaks: breaks.iter().copied().collect(),
            day_breaks: day_breaks
                .iter()
                .map(|(day, breaks)| (*day, breaks.iter().copied().collect()))
                .collect(),
        }
    }

    #[test]
    fn breaks_follow_a_slot_and_last_a_bounded_time() {
        assert!(validate_breaks(&config(&[(2, 20), (4, 10)], &[])).is_ok());
        assert!(validate_breaks(&config(&[(0, 20)], &[])).is_err());
        assert!(validate_breaks(&config(&[(7, 20)], &[])).is_err());
        assert!(validate_breaks(&config(&[(2, 0)], &[])).is_err());
        assert!(validate_breaks(&config(&[(2, 181)], &[])).is_err());
    }

    #[test]
    fn only_weekdays_have_breaks_of_their_own() {
        assert!(validate_breaks(&config(&[(2, 20)], &[(3, &[(1, 20)]), (6, &[])])).is_ok());
        assert!(validate_breaks(&config(&[], &[(8, &[(2, 20)])])).is_err());
        assert!(validate_breaks(&config(&[], &[(0, &[(2, 20)])])).is_err());
        assert!(validate_breaks(&config(&[], &[(3, &[(7, 20)])])).is_err());
    }

    #[test]
    fn substitutions_stay_within_the_week() {
        assert!(validate_schedule_sub(sub(Some(7), None)).is_ok());
        assert!(validate_schedule_sub(sub(None, None)).is_ok());
        assert!(validate_schedule_sub(sub(Some(8), None)).is_err());
        assert!(validate_schedule_sub(sub(Some(0), None)).is_err());
    }

    #[test]
    fn substitution_texts_are_bounded() {
        let long = "x".repeat(MAX_SCHEDULE_TEXT_CHARS + 1);
        assert!(validate_schedule_sub(sub(None, Some(&long))).is_err());
    }

    #[test]
    fn substitution_texts_are_trimmed() {
        let saved = validate_schedule_sub(sub(None, Some("  R101 "))).unwrap();
        assert_eq!(saved.room.as_deref(), Some("R101"));
    }

    #[test]
    fn substitutions_have_to_change_the_lesson() {
        let unchanged = || ScheduleSubDto {
            slot: None,
            duration: None,
            ..sub(None, Some("   "))
        };
        assert!(validate_schedule_sub(unchanged()).is_err());
        assert!(
            validate_schedule_sub(ScheduleSubDto {
                cancelled: Some(false),
                ..unchanged()
            })
            .is_err()
        );
        assert!(
            validate_schedule_sub(ScheduleSubDto {
                cancelled: Some(true),
                ..unchanged()
            })
            .is_ok()
        );
    }
}
