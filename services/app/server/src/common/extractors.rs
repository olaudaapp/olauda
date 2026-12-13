use crate::{
    common::{
        path_params::GroupPath,
        permission::{GroupPermissions, Permission, Standing},
        role::Role,
        tokens::AccessClaims,
    },
    error::{AppError, AppResult},
    identity::{users, web_session},
    state::AppState,
};
use axum::{
    Json,
    extract::{
        FromRef, FromRequest, FromRequestParts, Path, Request, State,
        rejection::{JsonRejection, PathRejection},
    },
    http::{header::AUTHORIZATION, request::Parts},
    middleware::Next,
    response::Response,
};
use axum_extra::extract::CookieJar;
use chrono::{DateTime, Utc};
use serde::de::DeserializeOwned;
use sqlx::PgPool;
use uuid::Uuid;
use validator::Validate;

/// Who is calling, as an access token of the authorization server vouches
/// for it. It carries no roles: every authorization decision reads the
/// current state from the database, so a revoked right never outlives the
/// request that revoked it.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub email: String,
    /// The authorization server's session the token was issued in (`sid`).
    pub session_id: Uuid,
    /// When the user last proved who they are in this session.
    pub authenticated_at: DateTime<Utc>,
    /// When the access token stops vouching for the caller.
    pub expires_at: DateTime<Utc>,
    /// The web session the request came with; `None` for a native app's
    /// bearer token.
    pub web_session: Option<Uuid>,
}

impl AuthUser {
    /// The identity the request's access token vouches for, before the
    /// account behind it is confirmed in good standing. A native app sends
    /// the token itself; the web app sends the cookie of the session that
    /// keeps it, so ending that session ends its access at once.
    pub async fn from_credentials(parts: &Parts, state: &AppState) -> AppResult<Self> {
        if let Some(token) = bearer_token(parts) {
            let claims = state
                .auth_keys
                .verify_access(token)
                .await
                .ok_or(AppError::TokenExpired)?;
            return Ok(Self::from_claims(claims, None));
        }

        let jar = CookieJar::from_headers(&parts.headers);
        let token = web_session::cookie_token(&jar).ok_or(AppError::AuthRequired)?;
        let session = web_session::find(&state.db, token)
            .await?
            .ok_or(AppError::AuthRequired)?;

        let claims = state
            .auth_keys
            .verify_access(&session.access_token)
            .await
            .filter(|claims| claims.sub == session.user_id)
            .ok_or(AppError::TokenExpired)?;
        Ok(Self::from_claims(claims, Some(session.id)))
    }

    pub fn from_claims(claims: AccessClaims, web_session: Option<Uuid>) -> Self {
        Self {
            user_id: claims.sub,
            authenticated_at: claims.authenticated_at(),
            expires_at: claims.expires_at(),
            session_id: claims.sid,
            email: claims.email,
            web_session,
        }
    }
}

fn bearer_token(parts: &Parts) -> Option<&str> {
    parts
        .headers
        .get(AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

impl<S> FromRequestParts<S> for AuthUser
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let state = AppState::from_ref(state);
        let user = Self::from_credentials(parts, &state).await?;

        users::admit(&state.db, &state.auth_server, &user).await?;

        Ok(user)
    }
}

#[derive(Debug, Clone)]
pub struct OptionalAuth(pub Option<AuthUser>);

impl<S> FromRequestParts<S> for OptionalAuth
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        match AuthUser::from_request_parts(parts, state).await {
            Ok(user) => Ok(OptionalAuth(Some(user))),
            Err(AppError::AuthRequired | AppError::TokenExpired) => Ok(OptionalAuth(None)),
            Err(e) => Err(e),
        }
    }
}

/// The caller's standing in the group named by the request path. The tenant
/// middleware resolves it once for every route nested under
/// `/groups/{group_id}`, so a handler can only be reached by a member (or a
/// superadmin) and never has to repeat the check.
#[derive(Debug, Clone)]
pub struct TenantContext {
    pub tenant_id: Uuid,
    pub tenant_role: Role,
    pub group_owner_id: Uuid,
    pub group_permissions: GroupPermissions,
    /// Read from the database, not the access token, so a revoked superadmin
    /// loses group access immediately instead of when the token expires.
    pub is_superadmin: bool,
    /// Private so no check can skip [`Self::standing`], which keeps callers
    /// with owner rights unmuted.
    is_muted: bool,
    /// Whether the member allowed Google Gemini to process what they add
    /// (`preferences.aiProcessing`).
    pub ai_processing_allowed: bool,
    pub user: AuthUser,
}

/// Whether a caller's platform role counts in a group. An AI assistant acts
/// as the member the user is, never with a superadmin's reach.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reach {
    Full,
    MemberOnly,
}

impl TenantContext {
    pub async fn resolve(db: &PgPool, user: AuthUser, tenant_id: Uuid) -> AppResult<Self> {
        Self::resolve_with(db, user, tenant_id, Reach::Full).await
    }

    pub async fn resolve_with(
        db: &PgPool,
        user: AuthUser,
        tenant_id: Uuid,
        reach: Reach,
    ) -> AppResult<Self> {
        // One round trip for everything a group request needs to authorize.
        let row = sqlx::query!(
            r#"
            SELECT g.owner_id,
                   g.permissions,
                   g.banned_at IS NOT NULL AS "banned!",
                   (SELECT r.name FROM user_roles ur
                    JOIN roles r ON r.id = ur.role_id
                    WHERE ur.user_id = $1 AND ur.tenant_id = g.id) AS "tenant_role?",
                   EXISTS (
                       SELECT 1 FROM user_roles
                       WHERE user_id = $1 AND tenant_id IS NULL AND role_id = $3
                   ) AS "is_superadmin!",
                   EXISTS (
                       SELECT 1 FROM group_mutes WHERE tenant_id = g.id AND user_id = $1
                   ) AS "is_muted!",
                   EXISTS (
                       SELECT 1 FROM users u
                       WHERE u.id = $1
                         AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                   ) AS "session_active!",
                   COALESCE((
                       SELECT (u.preferences->>'aiProcessing')::boolean FROM users u WHERE u.id = $1
                   ), false) AS "ai_processing_allowed!",
                   (SELECT shutdown FROM access_controls) AS "shutdown!"
            FROM groups g
            WHERE g.id = $2
            "#,
            user.user_id,
            tenant_id,
            Role::Superadmin.db_id_i32()
        )
        .fetch_optional(db)
        .await?;

        let row = row.ok_or_else(group_not_found)?;
        let is_superadmin = row.is_superadmin && reach == Reach::Full;

        // A banned user is signed out rather than told to come back later.
        if !row.session_active {
            return Err(AppError::TokenExpired);
        }
        if row.shutdown && !is_superadmin {
            return Err(AppError::Shutdown);
        }

        let tenant_role = match (is_superadmin, row.tenant_role.as_deref()) {
            (true, _) => Role::Superadmin,
            (false, Some(role)) => Role::from_str_or_user(role),
            (false, None) => return Err(group_not_found()),
        };

        // Checked after membership, so non-members still cannot tell a banned
        // group from a missing one. Superadmins keep access to review it.
        if row.banned && !is_superadmin {
            return Err(AppError::GroupBanned {
                group_id: tenant_id,
            });
        }

        Ok(Self {
            tenant_id,
            tenant_role,
            group_owner_id: row.owner_id,
            group_permissions: GroupPermissions::from_json_with_defaults(&row.permissions),
            is_superadmin,
            is_muted: row.is_muted,
            ai_processing_allowed: row.ai_processing_allowed,
            user,
        })
    }

    /// Refuses a request that would hand content to Google Gemini unless
    /// the member allowed it.
    pub fn require_ai_processing(&self) -> AppResult<()> {
        if self.ai_processing_allowed {
            Ok(())
        } else {
            Err(AppError::AiProcessingNotAllowed)
        }
    }

    pub fn is_owner(&self) -> bool {
        self.group_owner_id == self.user.user_id
    }

    pub fn standing(&self) -> Standing {
        Standing::resolve(self.tenant_role, self.has_owner_rights(), self.is_muted)
    }

    pub fn can(&self, permission: Permission) -> bool {
        self.group_permissions.allows(self.standing(), permission)
    }

    /// Tells a muted caller why, so the client can explain it.
    pub fn require(&self, permission: Permission) -> AppResult<()> {
        self.ensure_not_muted()?;
        if self.can(permission) {
            Ok(())
        } else {
            Err(AppError::forbidden("Insufficient permissions."))
        }
    }

    pub fn require_any(&self, permissions: &[Permission]) -> AppResult<()> {
        self.ensure_not_muted()?;
        if permissions.iter().any(|&p| self.can(p)) {
            Ok(())
        } else {
            Err(AppError::forbidden("Insufficient permissions."))
        }
    }

    /// For changes that need no permission, such as editing one's own task.
    pub fn ensure_not_muted(&self) -> AppResult<()> {
        match self.standing() {
            Standing::Muted => Err(AppError::MutedInGroup {
                group_id: self.tenant_id,
            }),
            Standing::OwnerRights | Standing::Member(_) => Ok(()),
        }
    }

    /// Superadmins act with the owner's rights in every group, whether or not
    /// they are a member of it.
    pub fn has_owner_rights(&self) -> bool {
        self.is_superadmin || self.is_owner()
    }

    pub fn effective_permissions(&self) -> Vec<Permission> {
        self.group_permissions
            .effective_permissions(self.standing())
    }
}

/// Non-members get the same answer as for a missing or malformed group id, so
/// group ids cannot be probed for existence.
fn group_not_found() -> AppError {
    AppError::not_found("Group not found.")
}

/// Route layer for everything nested under `/groups/{group_id}`. It reads
/// the token without the [`AuthUser`] extractor because the tenant query
/// already confirms the account is in good standing and that shutdown
/// admits the caller, saving a round trip per request. An account the API
/// has not seen yet has no group to open.
pub async fn resolve_tenant(
    State(state): State<AppState>,
    path: Result<Path<GroupPath>, PathRejection>,
    request: Request,
    next: Next,
) -> AppResult<Response> {
    let (parts, body) = request.into_parts();
    let user = AuthUser::from_credentials(&parts, &state).await?;
    let mut request = Request::from_parts(parts, body);
    let Path(GroupPath { group_id }) = path.map_err(|_| group_not_found())?;
    let tenant = TenantContext::resolve(&state.db, user, group_id).await?;
    request.extensions_mut().insert(tenant);
    Ok(next.run(request).await)
}

impl<S> FromRequestParts<S> for TenantContext
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        from_route_layer(parts, "resolve_tenant")
    }
}

/// A caller whose superadmin role was confirmed against the database for this
/// request by the `require_superadmin` route layer.
#[derive(Debug, Clone)]
pub struct SuperAdmin(pub AuthUser);

/// Route layer for the platform administration endpoints.
pub async fn require_superadmin(
    State(state): State<AppState>,
    user: AuthUser,
    mut request: Request,
    next: Next,
) -> AppResult<Response> {
    if !crate::user::standing::is_superadmin(&state.db, user.user_id).await? {
        return Err(AppError::forbidden("Super-admin privileges required."));
    }
    request.extensions_mut().insert(SuperAdmin(user));
    Ok(next.run(request).await)
}

impl<S> FromRequestParts<S> for SuperAdmin
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        from_route_layer(parts, "require_superadmin")
    }
}

/// Reading a guard's result without its layer is a routing bug, not a
/// client error, so it fails loudly.
fn from_route_layer<T: Clone + Send + Sync + 'static>(
    parts: &Parts,
    layer: &str,
) -> Result<T, AppError> {
    parts.extensions.get::<T>().cloned().ok_or_else(|| {
        AppError::internal(format!(
            "{} extracted on a route without the {layer} layer",
            std::any::type_name::<T>()
        ))
    })
}

/// `Json<T>` that runs the DTO's `validate()` before the handler sees it, so
/// handlers never carry validation boilerplate.
pub struct ValidatedJson<T>(pub T);

impl<T, S> FromRequest<S> for ValidatedJson<T>
where
    T: DeserializeOwned + Validate,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(value) = Json::<T>::from_request(req, state)
            .await
            .map_err(|e: JsonRejection| AppError::BadRequest(e.body_text()))?;

        value.validate().map_err(|e| {
            AppError::Validation(e.field_errors().keys().map(ToString::to_string).collect())
        })?;

        Ok(ValidatedJson(value))
    }
}
