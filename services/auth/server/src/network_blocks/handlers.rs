use super::service::NetworkBlockService;
use crate::{
    common::extractors::ServiceCaller,
    error::AppResult,
    internal::dto::{NetworkBlockDto, NewNetworkBlockDto},
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, State},
};
use uuid::Uuid;

/// The blocks that hold now, newest first.
#[utoipa::path(
    get,
    path = "/network-blocks",
    tag = "internal",
    responses((status = 200, body = Vec<NetworkBlockDto>)),
)]
pub async fn list_network_blocks(
    State(state): State<AppState>,
    _: ServiceCaller,
) -> AppResult<Json<Vec<NetworkBlockDto>>> {
    Ok(Json(NetworkBlockService::from_state(&state).list().await?))
}

/// Blocks a network from signing in and up, or renews its block.
#[utoipa::path(
    post,
    path = "/network-blocks",
    tag = "internal",
    request_body = NewNetworkBlockDto,
    responses((status = 200, body = NetworkBlockDto)),
)]
pub async fn block_network(
    State(state): State<AppState>,
    _: ServiceCaller,
    Json(dto): Json<NewNetworkBlockDto>,
) -> AppResult<Json<NetworkBlockDto>> {
    Ok(Json(
        NetworkBlockService::from_state(&state).block(&dto).await?,
    ))
}

#[utoipa::path(
    delete,
    path = "/network-blocks/{id}",
    tag = "internal",
    params(("id" = Uuid, Path)),
    responses((status = 200, body = NetworkBlockDto)),
)]
pub async fn unblock_network(
    State(state): State<AppState>,
    _: ServiceCaller,
    Path(id): Path<Uuid>,
) -> AppResult<Json<NetworkBlockDto>> {
    Ok(Json(
        NetworkBlockService::from_state(&state).unblock(id).await?,
    ))
}
