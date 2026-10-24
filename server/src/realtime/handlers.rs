use super::{
    event::Event, feed::into_stream, invite_feed::InviteFeed, public_feed::PublicFeed,
    user_feed::UserFeed,
};
use crate::{
    common::{client::ClientInfo, extractors::AuthUser},
    error::{AppError, AppResult},
    group::invite_token::InviteToken,
    state::AppState,
};
use axum::{
    extract::{Path, State},
    response::Response,
};

/// The signed-in user's live updates, one JSON event per line. The stream
/// ends when the access token expires; the app then reconnects with a fresh
/// one.
#[utoipa::path(
    get,
    path = "/events",
    tag = "realtime",
    responses((
        status = 200,
        description = "One `Event` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = Event,
    )),
)]
pub async fn events(State(s): State<AppState>, user: AuthUser) -> AppResult<Response> {
    Ok(into_stream(UserFeed::open(s, user).await?))
}

/// The live updates anyone may receive, signed in or not: shutdown and
/// paused sign-ups. Clients without a session listen here instead.
#[utoipa::path(
    get,
    path = "/events/public",
    tag = "realtime",
    responses((
        status = 200,
        description = "One `Event` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = Event,
    )),
)]
pub async fn public_events(State(s): State<AppState>, client: ClientInfo) -> AppResult<Response> {
    let permit = s
        .realtime
        .visitor_permit(client.ip)
        .ok_or(AppError::TooManyStreams)?;

    Ok(into_stream(PublicFeed::new(s.realtime.clone(), permit)))
}

/// Tells whoever holds an invite link when its preview changes or the link
/// stops opening, signed in or not. The stream ends with the link.
#[utoipa::path(
    get,
    path = "/invites/{token}/events",
    tag = "realtime",
    params(("token" = String, Path)),
    responses((
        status = 200,
        description = "One `Event` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = Event,
    )),
)]
pub async fn invite_events(
    State(s): State<AppState>,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<Response> {
    let token: InviteToken = token.parse()?;
    let permit = s
        .realtime
        .visitor_permit(client.ip)
        .ok_or(AppError::TooManyStreams)?;

    Ok(into_stream(InviteFeed::open(s, token, permit).await?))
}
