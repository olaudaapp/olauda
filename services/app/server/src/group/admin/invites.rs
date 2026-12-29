//! The group's invites as its moderators manage them. An invite for one person
//! is created in `group::service`.

use super::service::GroupAdminService;
use crate::{
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        group_type::GroupType,
    },
    error::{AppError, AppResult},
    group::{dto::GroupInviteDto, invite_token::InviteToken, service::INVITE_TTL},
    realtime::event::{GroupTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
};
use chrono::{DateTime, Utc};
use serde_json::json;
use sqlx::PgExecutor;
use uuid::Uuid;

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

/// The group's invites, newest first, or only the one with this id.
async fn load_invites(
    db: impl PgExecutor<'_>,
    tenant_id: Uuid,
    id: Option<Uuid>,
) -> Result<Vec<Invite>, sqlx::Error> {
    sqlx::query_as!(
        Invite,
        r#"SELECT id, token, created_by, created_at, expires_at, max_uses, use_count,
                  used_at, used_by, revoked_at, revoked_by,
                  (SELECT name FROM users WHERE id = created_by) AS created_by_name,
                  (SELECT a.public_id FROM users u JOIN assets a ON a.id = u.avatar_id
                   WHERE u.id = created_by) AS created_by_avatar,
                  (SELECT name FROM users WHERE id = used_by) AS used_by_name,
                  (SELECT name FROM users WHERE id = revoked_by) AS revoked_by_name
           FROM group_invites
           WHERE tenant_id = $1 AND ($2::uuid IS NULL OR id = $2)
           ORDER BY created_at DESC"#,
        tenant_id,
        id
    )
    .fetch_all(db)
    .await
}

async fn load_invite(db: impl PgExecutor<'_>, tenant_id: Uuid, id: Uuid) -> AppResult<Invite> {
    load_invites(db, tenant_id, Some(id))
        .await?
        .pop()
        .ok_or_else(|| AppError::internal("Invite vanished within its transaction"))
}

impl GroupAdminService {
    pub async fn get_invites(&self, tenant_id: Uuid) -> AppResult<Vec<GroupInviteDto>> {
        let now = Utc::now();
        Ok(load_invites(&self.db, tenant_id, None)
            .await?
            .into_iter()
            .map(|invite| invite.into_dto(now, &self.cloudinary))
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
        .ok_or_else(AppError::group_not_found)?;

        let open_id = sqlx::query_scalar!(
            r#"SELECT id FROM group_invites
               WHERE tenant_id = $1 AND max_uses > 1
                 AND expires_at > now() AND used_at IS NULL AND revoked_at IS NULL
               ORDER BY created_at DESC
               LIMIT 1"#,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?;

        if let Some(id) = open_id {
            let invite = load_invite(&mut *tx, tenant_id, id).await?;
            return Ok(invite.into_dto(Utc::now(), &self.cloudinary));
        }

        let token = InviteToken::generate();
        let id = sqlx::query_scalar!(
            r#"INSERT INTO group_invites (token, tenant_id, created_by, expires_at, max_uses)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id"#,
            token.as_str(),
            tenant_id,
            user_id,
            Utc::now() + INVITE_TTL,
            shared_invite_capacity(group_type)
        )
        .fetch_one(&mut *tx)
        .await?;
        let invite = load_invite(&mut *tx, tenant_id, id).await?;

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

#[cfg(test)]
mod tests {
    use super::*;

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
