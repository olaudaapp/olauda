//! What the protocol endpoints store and sign: authorization requests waiting
//! for a sign-in, authorization codes, and the tokens issued for them.

use super::{
    browser_session::BrowserSession,
    clients::Client,
    dto::{AuthorizeQuery, TokenResponseDto},
    error::OAuthError,
    pkce,
};
use crate::{
    agents::service::AgentService,
    auth::token::{
        Access, CODE_REUSE, IssueTokenParams, IssuedTokens, RefreshRejection, SessionOrigin,
        TokenService,
    },
    common::{
        app_build::AppBuild,
        client::ClientInfo,
        tokens::{
            ACCESS_TOKEN_TTL, ACCESS_TOKEN_TYPE, AGENT_CLIENT_PREFIX, JWT_TYPE, ServiceClaims,
            agent_scope, now_secs,
        },
    },
    config::{AUTHORIZATION_CODE_TTL, AUTHORIZATION_REQUEST_TTL, ID_TOKEN_TTL, chrono_ttl},
    error::{AppError, AppResult},
    state::AppState,
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use chrono::{DateTime, Utc};
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

/// An authorization request waiting for the user at the auth client.
#[derive(Debug, Clone)]
pub struct PendingAuthorization {
    pub id: Uuid,
    pub client_id: String,
    pub redirect_uri: String,
    pub scope: String,
    pub state: Option<String>,
    pub nonce: Option<String>,
    pub code_challenge: String,
    /// The user has to sign in for this request even if the browser is
    /// signed in already (`prompt=login`, or an exceeded `max_age`).
    pub prompt_login: bool,
    pub created_at: DateTime<Utc>,
}

/// The ID token of OpenID Connect Core section 2.
#[derive(Debug, Serialize)]
struct IdTokenClaims<'a> {
    iss: &'a str,
    sub: Uuid,
    aud: &'a str,
    exp: u64,
    iat: u64,
    auth_time: i64,
    sid: Uuid,
    #[serde(skip_serializing_if = "Option::is_none")]
    nonce: Option<&'a str>,
    email: &'a str,
    email_verified: bool,
}

pub struct OidcService {
    state: AppState,
}

impl OidcService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    fn db(&self) -> &PgPool {
        &self.state.db
    }

    /// Keeps the request until the user signed in at the auth client.
    pub async fn park(&self, query: &AuthorizeQuery, prompt_login: bool) -> AppResult<Uuid> {
        let id = sqlx::query_scalar!(
            r#"INSERT INTO authorization_requests
                (client_id, redirect_uri, scope, state, nonce, code_challenge, prompt_login,
                 expires_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               RETURNING id"#,
            query.client_id,
            query.redirect_uri,
            query.scope,
            query.state,
            query.nonce,
            query.code_challenge,
            prompt_login,
            Utc::now() + chrono_ttl(AUTHORIZATION_REQUEST_TTL),
        )
        .fetch_one(self.db())
        .await?;

        Ok(id)
    }

    pub async fn parked(&self, id: Uuid) -> AppResult<Option<PendingAuthorization>> {
        let pending = sqlx::query_as!(
            PendingAuthorization,
            r#"SELECT id, client_id, redirect_uri, scope, state, nonce, code_challenge,
                      prompt_login, created_at
               FROM authorization_requests
               WHERE id = $1 AND expires_at > now()"#,
            id
        )
        .fetch_optional(self.db())
        .await?;

        Ok(pending)
    }

    /// Removes a parked request, so it is answered only once. `false` when
    /// another resumption took it first.
    pub async fn forget_parked(&self, id: Uuid) -> AppResult<bool> {
        let removed = sqlx::query!(r#"DELETE FROM authorization_requests WHERE id = $1"#, id)
            .execute(self.db())
            .await?
            .rows_affected();

        Ok(removed == 1)
    }

    /// Issues the code the browser takes back to the client, for the user
    /// the browser's sign-in names.
    pub async fn issue_code(
        &self,
        request: &PendingAuthorization,
        session: &BrowserSession,
    ) -> AppResult<String> {
        let code = BASE64_URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>());
        // Disconnecting an assistant must not sign the browser out here, so
        // its session is not tied to the sign-in it was agreed to in.
        let browser_session_id =
            (!request.client_id.starts_with(AGENT_CLIENT_PREFIX)).then_some(session.id);

        sqlx::query!(
            r#"INSERT INTO authorization_codes
                (code_hash, client_id, redirect_uri, scope, nonce, code_challenge, user_id,
                 authenticated_at, expires_at, browser_session_id)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)"#,
            hash(&code),
            request.client_id,
            request.redirect_uri,
            request.scope,
            request.nonce,
            request.code_challenge,
            session.user_id,
            session.authenticated_at,
            Utc::now() + chrono_ttl(AUTHORIZATION_CODE_TTL),
            browser_session_id,
        )
        .execute(self.db())
        .await?;

        Ok(code)
    }

    /// Redeems a code for the session it starts. A code that comes back
    /// after it was redeemed ends that session: someone else has it.
    pub async fn redeem_code(
        &self,
        client: &Client,
        code: &str,
        redirect_uri: &str,
        code_verifier: &str,
        client_info: &ClientInfo,
        app: &AppBuild,
    ) -> Result<TokenResponseDto, OAuthError> {
        let tokens = TokenService::from_state(&self.state);
        let mut tx = self.db().begin().await?;

        let Some(grant) = sqlx::query!(
            r#"SELECT c.client_id, c.redirect_uri, c.scope, c.nonce, c.code_challenge, c.user_id,
                      c.authenticated_at, c.redeemed_at, c.family_id, c.expires_at, c.browser_session_id,
                      a.email, a.suspended
               FROM authorization_codes c
               JOIN accounts a ON a.id = c.user_id
               WHERE c.code_hash = $1
               FOR UPDATE OF c"#,
            hash(code)
        )
        .fetch_optional(&mut *tx)
        .await?
        else {
            return Err(OAuthError::invalid_grant());
        };

        if grant.redeemed_at.is_some() {
            if let Some(family_id) = grant.family_id {
                tracing::warn!(%family_id, "Authorization code replayed, its session ends");
                tokens
                    .revoke_family(&mut tx, family_id, CODE_REUSE)
                    .await
                    .map_err(OAuthError::from)?;
                tx.commit().await?;
            }
            return Err(OAuthError::invalid_grant());
        }

        let valid = grant.client_id == client.id
            && grant.redirect_uri == redirect_uri
            && grant.expires_at > Utc::now()
            && !grant.suspended
            && pkce::verifies(code_verifier, &grant.code_challenge);
        if !valid {
            return Err(OAuthError::invalid_grant());
        }

        let access = if client.is_agent() {
            // The user agreed at the consent page; without that the code
            // was never issued, and a grant taken back since counts too.
            let may_write = AgentService::granted_write(&mut tx, grant.user_id, &client.id)
                .await?
                .ok_or_else(OAuthError::invalid_grant)?;
            Access::Agent { may_write }
        } else {
            Access::App
        };

        let (family_id, issued) = tokens
            .issue_pair(
                &mut tx,
                IssueTokenParams {
                    user_id: grant.user_id,
                    email: &grant.email,
                    client_id: &client.id,
                    client: client_info,
                    app,
                    origin: SessionOrigin::Authorization {
                        authenticated_at: grant.authenticated_at,
                        browser_session_id: grant.browser_session_id,
                    },
                    access,
                },
            )
            .await
            .map_err(OAuthError::from)?;

        sqlx::query!(
            r#"UPDATE authorization_codes SET redeemed_at = now(), family_id = $2
               WHERE code_hash = $1"#,
            hash(code),
            family_id
        )
        .execute(&mut *tx)
        .await?;

        let response = match access {
            // An assistant learns who the user is from the tools it is given,
            // not from an ID token.
            Access::Agent { may_write } => {
                TokenResponseDto::new(issued, None, agent_scope(may_write))
            }
            Access::App => {
                let id_token = self
                    .sign_id_token(IdTokenClaims {
                        iss: &self.state.config.issuer,
                        sub: grant.user_id,
                        aud: &client.id,
                        exp: now_secs() + ID_TOKEN_TTL.as_secs(),
                        iat: now_secs(),
                        auth_time: grant.authenticated_at.timestamp(),
                        sid: family_id,
                        nonce: grant.nonce.as_deref(),
                        email: &grant.email,
                        email_verified: true,
                    })
                    .map_err(OAuthError::from)?;
                TokenResponseDto::new(issued, Some(id_token), grant.scope)
            }
        };

        tx.commit().await?;

        Ok(response)
    }

    /// A refresh of an assistant gets what the user grants it now, so a
    /// change of mind applies within one access token's lifetime.
    pub async fn refresh(
        &self,
        client: &Client,
        refresh_token: &str,
        client_info: &ClientInfo,
        app: &AppBuild,
    ) -> Result<TokenResponseDto, OAuthError> {
        let tokens = TokenService::from_state(&self.state);
        let access = if client.is_agent() {
            let Some(user_id) = tokens.refresh_token_user(refresh_token).await? else {
                return Err(OAuthError::invalid_grant());
            };
            let mut conn = self.db().acquire().await?;
            let may_write = AgentService::granted_write(&mut conn, user_id, &client.id)
                .await?
                .ok_or_else(OAuthError::invalid_grant)?;
            Access::Agent { may_write }
        } else {
            Access::App
        };

        let rotated = tokens
            .rotate(refresh_token, &client.id, client_info, app, access)
            .await
            .map_err(OAuthError::from)?;

        let issued: IssuedTokens = rotated.map_err(|rejection: RefreshRejection| {
            tracing::info!(?rejection, "Refresh rejected, the client is signed out");
            OAuthError::invalid_grant()
        })?;

        let scope = match access {
            Access::Agent { may_write } => agent_scope(may_write),
            Access::App => String::new(),
        };
        Ok(TokenResponseDto::new(issued, None, scope))
    }

    /// A token for the client itself, for the service API.
    pub fn issue_service_token(&self, client: &Client, scope: &str) -> AppResult<TokenResponseDto> {
        let now = now_secs();
        let claims = ServiceClaims {
            iss: self.state.config.issuer.clone(),
            sub: client.id.clone(),
            aud: self.state.config.issuer.clone(),
            exp: now + ACCESS_TOKEN_TTL.as_secs(),
            iat: now,
            jti: Uuid::new_v4(),
            client_id: client.id.clone(),
            scope: scope.to_owned(),
        };

        let access_token = self
            .state
            .config
            .signing_keys
            .active()
            .sign(ACCESS_TOKEN_TYPE, &claims)
            .map_err(|e| AppError::internal(format!("Failed to sign service token: {e}")))?;

        Ok(TokenResponseDto {
            access_token,
            token_type: "Bearer",
            expires_in: ACCESS_TOKEN_TTL.as_secs(),
            refresh_token: None,
            id_token: None,
            scope: Some(scope.to_owned()),
        })
    }

    fn sign_id_token(&self, claims: IdTokenClaims<'_>) -> AppResult<String> {
        self.state
            .config
            .signing_keys
            .active()
            .sign(JWT_TYPE, &claims)
            .map_err(|e| AppError::internal(format!("Failed to sign ID token: {e}")))
    }
}

fn hash(code: &str) -> String {
    hex::encode(Sha256::digest(code.as_bytes()))
}
