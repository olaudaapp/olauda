use super::{
    event::Event, feed::into_sse, invite_feed::InviteFeed, public_feed::PublicFeed,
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
    response::sse::{self, Sse},
};
use futures_util::Stream;

/// The signed-in user's live updates as server-sent events. The stream ends
/// when the access token expires; the browser then reconnects with a fresh
/// token.
#[utoipa::path(
    get,
    path = "/events",
    tag = "realtime",
    responses((
        status = 200,
        description = "One `Event` per message",
        content_type = "text/event-stream",
        body = Event,
    )),
)]
pub async fn events(
    State(s): State<AppState>,
    user: AuthUser,
) -> AppResult<Sse<impl Stream<Item = Result<sse::Event, axum::Error>>>> {
    Ok(into_sse(UserFeed::open(s, user).await?))
}

/// The live updates anyone may receive, signed in or not: shutdown and
/// paused sign-ups. Clients without a session listen here instead.
#[utoipa::path(
    get,
    path = "/events/public",
    tag = "realtime",
    responses((
        status = 200,
        description = "One `Event` per message",
        content_type = "text/event-stream",
        body = Event,
    )),
)]
pub async fn public_events(
    State(s): State<AppState>,
    client: ClientInfo,
) -> AppResult<Sse<impl Stream<Item = Result<sse::Event, axum::Error>>>> {
    let permit = s
        .realtime
        .visitor_permit(client.ip)
        .ok_or(AppError::TooManyStreams)?;

    Ok(into_sse(PublicFeed::new(s.realtime.clone(), permit)))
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
        description = "One `Event` per message",
        content_type = "text/event-stream",
        body = Event,
    )),
)]
pub async fn invite_events(
    State(s): State<AppState>,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<Sse<impl Stream<Item = Result<sse::Event, axum::Error>>>> {
    let token: InviteToken = token.parse()?;
    let permit = s
        .realtime
        .visitor_permit(client.ip)
        .ok_or(AppError::TooManyStreams)?;

    Ok(into_sse(InviteFeed::open(s, token, permit).await?))
}
