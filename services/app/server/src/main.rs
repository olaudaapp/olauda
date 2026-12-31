mod access_control;
mod activity_log;
mod agents;
mod announcements;
mod api;
mod assets;
mod auth_events;
mod common;
mod config;
mod data_export;
mod error;
mod event_streams;
mod group;
mod holidays;
mod identity;
mod items;
mod notes;
mod push;
mod realtime;
mod reports;
mod schedule;
mod schedule_editor;
mod security_log;
mod security_settings;
mod shares;
mod state;
mod suggestions;
mod super_admin;
mod system;
mod system_announcements;
mod uploads;
mod user;
mod widgets;

use anyhow::Context;
use axum::Router;
use config::Config;
use realtime::feed::STREAM_CONTENT_TYPE;
use sqlx::postgres::PgPoolOptions;
use state::AppState;
use tower_http::{
    compression::{
        CompressionLayer,
        predicate::{DefaultPredicate, NotForContentType, Predicate},
    },
    cors::{AllowHeaders, AllowMethods, CorsLayer},
    request_id::{MakeRequestUuid, SetRequestIdLayer},
    trace::TraceLayer,
};
use tracing::info;
use tracing_subscriber::{EnvFilter, layer::SubscriberExt, util::SubscriberInitExt};
use uploads::pdf_worker;

fn main() -> anyhow::Result<()> {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() == Some(pdf_worker::COMMAND) {
        return pdf_worker::run(args.next());
    }
    serve()
}

#[tokio::main]
async fn serve() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,app_server=debug,tower_http=debug".into()),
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

    identity::users::name_unnamed(&db)
        .await
        .context("Failed to store the generated names")?;

    info!("Database connected and migrations applied.");

    let state = AppState::new(db, config)?;

    // Before the first request, so no outdated app slips through while the
    // minimums are still unknown.
    let controls = access_control::service::load(&state.db)
        .await
        .context("Failed to load the access controls")?;
    state.app_versions.set(controls.minimum_app_versions());

    // Requests arriving before the keys can verify nothing; the keys are
    // fetched again when a token names one the API does not know.
    state.auth_keys.refetch().await;
    if let Err(e) = access_control::service::mirror(&state).await {
        tracing::warn!("Access controls not mirrored to the authorization server: {e}");
    }

    auth_events::spawn(&state);
    push::spawn(&state);
    assets::sweep::spawn(
        state.db.clone(),
        state.cloudinary.clone(),
        state.asset_sweep.clone(),
    );
    uploads::conversion::spawn(&state);
    system_announcements::notices::spawn(
        state.db.clone(),
        state.system_announcement_notices.clone(),
    );
    super_admin::memory_sampler::spawn(state.db.clone());
    state.agent_limits.spawn_pruning();
    state.schedule_import_limits.spawn_pruning();
    state.solution_limits.spawn_pruning();
    state.file_draft_limits.spawn_pruning();
    state.schedule_suggestion_limits.spawn_pruning();

    let (api, _) = api::router(&state);

    // The web app sends its session cookie; the native apps' web views send
    // bearer tokens from their own origins.
    let origins = std::iter::once(state.config.app_origin.as_str())
        .chain(api::NATIVE_APP_ORIGINS)
        .map(str::parse::<axum::http::HeaderValue>)
        .collect::<Result<Vec<_>, _>>()
        .context("Invalid APP_ORIGIN")?;

    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_credentials(true)
        .allow_methods(AllowMethods::list([
            axum::http::Method::GET,
            axum::http::Method::POST,
            axum::http::Method::PUT,
            axum::http::Method::PATCH,
            axum::http::Method::DELETE,
            axum::http::Method::OPTIONS,
        ]))
        .allow_headers(AllowHeaders::list([
            axum::http::header::CONTENT_TYPE,
            axum::http::header::AUTHORIZATION,
            axum::http::HeaderName::from_static(common::app_version::PLATFORM_HEADER),
            axum::http::HeaderName::from_static(common::app_version::VERSION_HEADER),
        ]));

    let realtime = state.realtime.clone();
    realtime.spawn_listener(state.config.database_url.clone());

    let app = Router::new()
        .merge(api.with_state(state))
        .layer(cors)
        // Compression holds a response back until enough of it arrived,
        // which a live update stream never sends in one go.
        .layer(CompressionLayer::new().compress_when(
            DefaultPredicate::new().and(NotForContentType::const_new(STREAM_CONTENT_TYPE)),
        ))
        .layer(TraceLayer::new_for_http().make_span_with(request_span))
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid));

    let addr = std::net::SocketAddr::from(([0, 0, 0, 0], port));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .context("Failed to bind TCP listener")?;

    info!("Server listening on {addr}");

    // The peer's address is what rate limits fall back to without a
    // forwarding header, as for the calls between the two servers.
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        shutdown_signal().await;
        realtime.close();
    })
    .await
    .context("Server error")?;

    Ok(())
}

/// Names a request by its route rather than its path: a calendar feed's path
/// is the secret that opens it, and no log may hold one. `Router::layer` runs
/// the layer per route, so the matched route is known here.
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
/// still finish: a refresh cut off after the authorization server rotated
/// the token leaves the session holding a spent one, and replaying that later
/// revokes it as theft.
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
