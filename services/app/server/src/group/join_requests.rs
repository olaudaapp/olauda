//! How someone outside a group asks for an invite. They make a link and send
//! it to the chat themselves, so the group learns who asks from the person
//! who sent it, not from us. A member who may invite allows it there, which
//! lets in only whoever made the link, not everyone who can open it.

use super::{
    dto::{CreateJoinRequestDto, JoinRequestAcceptedDto, JoinRequestDto, JoinRequestStatus},
    invite_token::InviteToken,
    service::{AcceptInviteParams, GroupService, create_invite_for},
};
use crate::{
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, Delivery},
        link_preview::LinkPreview,
        link_token::LinkToken,
        locale::Locale,
        permission::Permission,
    },
    error::{AppError, AppResult},
    identity::extractors::{AuthUser, TenantContext},
    shares::service::SharesService,
    state::AppState,
};
use chrono::{DateTime, TimeDelta, Utc};
use sqlx::PgPool;
use uuid::Uuid;

const REQUEST_TTL: TimeDelta = TimeDelta::days(7);

/// A request that can still be allowed, or that was and still lets its
/// creator in or already did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenJoinRequest {
    pub group_id: Uuid,
    pub group_name: String,
    pub avatar_public_id: Option<String>,
    pub status: JoinRequestStatus,
    /// The account it was made with, if any.
    pub user_id: Option<Uuid>,
    /// The language of whoever asks.
    pub locale: Locale,
    pub expires_at: DateTime<Utc>,
}

pub struct JoinRequestsService {
    db: PgPool,
    cloudinary: Cloudinary,
}

impl JoinRequestsService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
        }
    }

    /// Takes a share link that opens, so only someone a member showed
    /// something to can ask. Announces nothing: until the link is sent, only
    /// the device that made it knows of the request.
    pub async fn create(
        &self,
        state: &AppState,
        user_id: Option<Uuid>,
        dto: &CreateJoinRequestDto,
    ) -> AppResult<()> {
        let share = SharesService::from_state(state)
            .require_open(&dto.share_token)
            .await?;

        let created = sqlx::query!(
            r#"INSERT INTO join_requests
                   (token_hash, secret_hash, user_id, tenant_id, item_id, note_id, language,
                    expires_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               ON CONFLICT (token_hash) DO NOTHING"#,
            dto.token.digest(),
            dto.secret.digest(),
            user_id,
            share.group_id,
            share.target.task_id(),
            share.target.note_id(),
            dto.language as Locale,
            Utc::now() + REQUEST_TTL
        )
        .execute(&self.db)
        .await?
        .rows_affected();

        if created == 0 {
            return Err(AppError::bad_request("This token is taken."));
        }
        Ok(())
    }

    /// The request behind `token` while it still leads somewhere. Allowing it
    /// makes an invite, so it ends with that invite: once a moderator revokes
    /// it or it expires unused.
    pub async fn find_open(&self, token: &LinkToken) -> AppResult<Option<OpenJoinRequest>> {
        Ok(sqlx::query_as!(
            OpenJoinRequest,
            r#"SELECT r.tenant_id AS group_id, g.name AS group_name,
                      avatar.public_id AS "avatar_public_id?",
                      CASE
                          WHEN r.invite_id IS NULL THEN 'waiting'
                          WHEN invite.used_at IS NULL THEN 'allowed'
                          ELSE 'joined'
                      END AS "status!: JoinRequestStatus",
                      r.user_id, r.language AS "locale: Locale", r.expires_at
               FROM join_requests r
               JOIN groups g ON g.id = r.tenant_id
               LEFT JOIN group_invites invite ON invite.id = r.invite_id
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               WHERE r.token_hash = $1 AND r.expires_at > now() AND g.banned_at IS NULL
                 AND (
                     r.invite_id IS NULL
                     OR invite.used_at IS NOT NULL
                     OR (invite.revoked_at IS NULL AND invite.expires_at > now())
                 )"#,
            token.digest()
        )
        .fetch_optional(&self.db)
        .await?)
    }

    async fn require_open(&self, token: &LinkToken) -> AppResult<OpenJoinRequest> {
        self.find_open(token).await?.ok_or_else(request_not_found)
    }

    pub async fn get(
        &self,
        token: &LinkToken,
        viewer: Option<AuthUser>,
    ) -> AppResult<JoinRequestDto> {
        let request = self.require_open(token).await?;
        let viewer_id = viewer.as_ref().map(|user| user.user_id);
        let member = match viewer {
            Some(user) => match TenantContext::resolve(&self.db, user, request.group_id).await {
                Ok(tc) => Some(tc),
                Err(AppError::NotFound(_)) => None,
                Err(err) => return Err(err),
            },
            None => None,
        };

        Ok(JoinRequestDto {
            avatar_url: request
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::Image)),
            group_name: request.group_name,
            status: request.status,
            asked_by_viewer: viewer_id.is_some() && request.user_id == viewer_id,
            viewer_may_allow: member
                .as_ref()
                .is_some_and(|tc| tc.can(Permission::InviteMembers)),
            group_id: member.map(|tc| tc.tenant_id),
        })
    }

    pub async fn link_preview(&self, token: &LinkToken) -> AppResult<LinkPreview> {
        let request = self.require_open(token).await?;

        Ok(LinkPreview {
            title: request.group_name,
            description: asks_to_join(request.locale).to_owned(),
            picture_url: request
                .avatar_public_id
                .map(|id| self.cloudinary.image_url(&id, Delivery::LinkPreview)),
        })
    }

    /// Lets the person who made the request join. What a member allows is an
    /// invite like any other: logged under their name, listed with the
    /// group's invites, and revoked there.
    pub async fn allow(
        &self,
        token: &LinkToken,
        user: AuthUser,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let request = self.require_open(token).await?;
        let tc = TenantContext::resolve(&self.db, user, request.group_id).await?;
        tc.require(Permission::InviteMembers)?;

        let mut tx = self.db.begin().await?;
        // Two members may open the link in the chat at the same time.
        let invite_id = sqlx::query_scalar!(
            r#"SELECT invite_id FROM join_requests WHERE token_hash = $1 FOR UPDATE"#,
            token.digest()
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(request_not_found)?;
        if invite_id.is_some() {
            return Ok(());
        }

        let invite = create_invite_for(&mut tx, tc.tenant_id, tc.user.user_id, client).await?;
        sqlx::query!(
            r#"UPDATE join_requests SET invite_id = $2, expires_at = $3 WHERE token_hash = $1"#,
            token.digest(),
            invite.id,
            invite.expires_at
        )
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;

        Ok(())
    }

    /// Joins the group with a request that was allowed. `secret` is what the
    /// device it was made on kept; whoever was signed in back then may leave
    /// it out.
    pub async fn accept(
        &self,
        state: &AppState,
        token: &LinkToken,
        secret: Option<&LinkToken>,
        user_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<JoinRequestAcceptedDto> {
        let request = sqlx::query!(
            r#"SELECT r.secret_hash, r.user_id, r.item_id, r.note_id,
                      invite.token AS "invite_token?"
               FROM join_requests r
               LEFT JOIN group_invites invite ON invite.id = r.invite_id
               WHERE r.token_hash = $1 AND r.expires_at > now()"#,
            token.digest()
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(request_not_found)?;

        let is_theirs = request.user_id == Some(user_id)
            || secret.is_some_and(|secret| secret.digest() == request.secret_hash);
        if !is_theirs {
            return Err(AppError::forbidden("Someone else made this request."));
        }
        let invite_token: InviteToken = request
            .invite_token
            .ok_or_else(|| AppError::forbidden("Nobody allowed this request yet."))?
            .parse()?;

        let accepted = GroupService::from_state(state)
            .accept_invite(AcceptInviteParams {
                user_id,
                token: &invite_token,
                client,
            })
            .await?;

        Ok(JoinRequestAcceptedDto {
            group_id: accepted.group_id,
            already_member: accepted.already_member,
            task_id: request.item_id,
            note_id: request.note_id,
        })
    }
}

/// A malformed token gets the same answer as an unknown one.
pub fn request_not_found() -> AppError {
    AppError::not_found("Nobody asks to join under this link.")
}

fn asks_to_join(locale: Locale) -> &'static str {
    match locale {
        Locale::De => "Jemand möchte dieser Gruppe in Olauda beitreten.",
        Locale::En => "Someone would like to join this group on Olauda.",
        Locale::Es => "Alguien quiere unirse a este grupo en Olauda.",
        Locale::Fr => "Quelqu’un souhaite rejoindre ce groupe sur Olauda.",
        Locale::Tr => "Biri Olauda’da bu gruba katılmak istiyor.",
    }
}
