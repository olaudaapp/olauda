mod account_actions;
mod agents;
mod api;
mod auth;
mod common;
mod config;
mod error;
mod events;
mod health;
mod internal;
mod mfa;
mod network_blocks;
mod oauth;
mod oidc;
mod passkeys;
mod reauth;
mod security_log;
mod state;

use anyhow::Context;
use axum::Router;
use config::Config;
use redis::aio::{ConnectionManager, ConnectionManagerConfig};
use sqlx::postgres::PgPoolOptions;
use state::AppState;
use std::time::Duration;
use tower_http::{
    request_id::{MakeRequestUuid, SetRequestIdLayer},
    trace::TraceLayer,
};
use tracing::info;
use tracing_subscriber::{EnvFilter, layer::SubscriberExt, util::SubscriberInitExt};

const BROKER_TIMEOUT: Duration = Duration::from_secs(10);
/// Docker waits ten seconds after SIGTERM in all; requests in flight had
/// their share of it first.
const NOTICE_SHUTDOWN_GRACE: Duration = Duration::from_secs(5);

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,auth_server=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer().json())
        .init();

    let config = Config::from_env().context("Failed to load configuration")?;
    let port = config.port;

    let db = PgPoolOptions::new()
        .max_connections(20)
        .connect(&config.database_url)
        .await
        .context("Failed to connect to database")?;

    sqlx::migrate!("../db/migrations")
        .run(&db)
        .await
        .context("Failed to run migrations")?;

    info!("Database connected and migrations applied.");

    let broker = redis::Client::open(config.event_broker_url.as_str())
        .context("EVENT_BROKER_URL must be a redis:// URL")?;
    // Without timeouts a broker that stops answering holds the relay forever;
    // with them the relay gives up and starts over.
    let broker_config = ConnectionManagerConfig::new()
        .set_connection_timeout(Some(BROKER_TIMEOUT))
        .set_response_timeout(Some(BROKER_TIMEOUT));
    let broker = ConnectionManager::new_lazy_with_config(broker, broker_config)
        .context("Failed to set up the event broker connection")?;
    events::relay::spawn(db.clone(), broker);

    let state = AppState::new(db, config)?;
    state
        .network_blocks
        .reload(&state.db)
        .await
        .context("Failed to load the network blocks")?;
    state.network_blocks.spawn_refresh(state.db.clone());

    let (api, _) = api::router(&state);

    let app = Router::new()
        .merge(api.with_state(state))
        .layer(TraceLayer::new_for_http().make_span_with(request_span))
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid));

    let addr = std::net::SocketAddr::from(([0, 0, 0, 0], port));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .context("Failed to bind TCP listener")?;

    info!("Authorization server listening on {addr}");

    // The peer's address is what rate limits fall back to without a
    // forwarding header, as for the calls between the two servers.
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .context("Server error")?;

    // The relay needs no such wait: its events stay in the outbox until the
    // broker holds them.
    auth::security_notice::finish_pending(NOTICE_SHUTDOWN_GRACE).await;

    Ok(())
}

/// Names a request by its route rather than its address: the query carries
/// authorization codes and one-time links, and no log may hold one.
/// `Router::layer` runs the layer per route, so the matched route is known
/// here.
fn request_span(request: &axum::extract::Request) -> tracing::Span {
    let route = request
        .extensions()
        .get::<axum::extract::MatchedPath>()
        .map(axum::extract::MatchedPath::as_str);
    tracing::debug_span!(
        "request",
        method = %request.method(),
        route,
        version = ?request.version(),
    )
}

/// Every deploy replaces the container with SIGTERM. Requests in flight must
/// still finish: a refresh cut off after its rotation commits leaves the
/// client holding a spent token, and replaying that later revokes the whole
/// session as theft.
async fn shutdown_signal() {
    let ctrl_c = async {
        if tokio::signal::ctrl_c().await.is_err() {
            std::future::pending::<()>().await;
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut sigterm) => {
                sigterm.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        () = ctrl_c => {},
        () = terminate => {},
    }

    info!("Shutting down after requests in flight finish");
}
