use super::{
    link_feed::{JoinRequestLink, LinkFeed, LiveLink, ShareLink},
    public_feed::PublicFeed,
    user_feed::UserFeed,
};
use crate::{
    common::client::ClientInfo,
    error::{AppError, AppResult},
    group::{invite_token::InviteToken, join_requests::request_not_found},
    identity::extractors::AuthUser,
    realtime::{event::Event, feed::into_stream},
    shares::service::share_not_found,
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

    Ok(into_stream(PublicFeed::new(s.realtime, permit)))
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
    follow(s, &client, token).await
}

/// Tells whoever holds a share link when the task or note behind it changes
/// or the link stops opening, signed in or not. The stream ends with the link.
#[utoipa::path(
    get,
    path = "/shares/{token}/events",
    tag = "realtime",
    params(("token" = String, Path)),
    responses((
        status = 200,
        description = "One `Event` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = Event,
    )),
)]
pub async fn share_events(
    State(s): State<AppState>,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<Response> {
    let token = token.parse().map_err(|_| share_not_found())?;
    follow(s, &client, ShareLink(token)).await
}

/// Tells whoever asked to join when a member allowed it, signed in or not.
/// The stream ends with the request.
#[utoipa::path(
    get,
    path = "/join-requests/{token}/events",
    tag = "realtime",
    params(("token" = String, Path)),
    responses((
        status = 200,
        description = "One `Event` per line (NDJSON); empty lines keep the connection alive",
        content_type = "application/x-ndjson",
        body = Event,
    )),
)]
pub async fn join_request_events(
    State(s): State<AppState>,
    client: ClientInfo,
    Path(token): Path<String>,
) -> AppResult<Response> {
    let token = token.parse().map_err(|_| request_not_found())?;
    follow(s, &client, JoinRequestLink(token)).await
}

async fn follow(s: AppState, client: &ClientInfo, link: impl LiveLink) -> AppResult<Response> {
    let permit = s
        .realtime
        .visitor_permit(client.ip)
        .ok_or(AppError::TooManyStreams)?;

    Ok(into_stream(LinkFeed::open(s, link, permit).await?))
}
