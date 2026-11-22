use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use std::{
    net::{IpAddr, SocketAddr},
    path::PathBuf,
    sync::Arc,
    time::SystemTime,
};
use tokio::{
    sync::Mutex,
    time::{sleep, Duration},
};
use tracing::{error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

mod geoip;
mod update;

use crate::geoip::{GeoIpState, LookupError};

type BoxError = Box<dyn std::error::Error + Send + Sync>;

const UPDATE_AFTER_DAYS: u64 = 7;
const CHECK_INTERVAL: Duration = Duration::from_secs(3600);
const RETRY_INTERVAL: Duration = Duration::from_secs(300);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);

struct AppConfig {
    port: u16,
    license_key: String,
    database_path: PathBuf,
}

impl AppConfig {
    fn from_env() -> Result<Self, BoxError> {
        let _ = dotenvy::dotenv();

        let port = std::env::var("PORT")
            .ok()
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(8080);

        let license_key = std::env::var("MAXMIND_LICENSE_KEY").unwrap_or_default();
        if license_key.trim().is_empty() {
            return Err("MAXMIND_LICENSE_KEY must be set".into());
        }

        let database_path = std::env::var("GEOIP_DATABASE_PATH")
            .ok()
            .filter(|path| !path.trim().is_empty())
            .unwrap_or_else(|| "data/GeoLite2-City.mmdb".to_string())
            .into();

        Ok(Self {
            port,
            license_key,
            database_path,
        })
    }
}

#[derive(Clone)]
struct AppState {
    geoip: GeoIpState,
    config: Arc<AppConfig>,
    http: reqwest::Client,
    /// Held while a database is downloaded and swapped in, so a manual and a
    /// scheduled update never write the same file at once.
    updating: Arc<Mutex<()>>,
}

impl AppState {
    /// Downloads the current database and switches lookups to it.
    async fn update_database(&self) -> Result<(), BoxError> {
        let _updating = self.updating.lock().await;
        self.download_and_load().await
    }

    /// The caller holds `updating`.
    async fn download_and_load(&self) -> Result<(), BoxError> {
        update::download_and_extract_db(
            &self.http,
            &self.config.license_key,
            &self.config.database_path,
        )
        .await?;
        self.geoip.load_database(&self.config.database_path).await
    }
}

#[tokio::main]
async fn main() -> Result<(), BoxError> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,geoip_server=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("Starting the GeoIP service...");

    let config = Arc::new(AppConfig::from_env()?);
    let state = AppState {
        geoip: GeoIpState::new(),
        http: reqwest::Client::builder()
            .timeout(DOWNLOAD_TIMEOUT)
            .build()?,
        config: config.clone(),
        updating: Arc::new(Mutex::new(())),
    };

    if tokio::fs::try_exists(&config.database_path).await? {
        if let Err(e) = state.geoip.load_database(&config.database_path).await {
            error!("Failed to load the existing database: {e}");
        }
    }

    // The first download runs in the background, so the server answers its
    // health check (as not ready) instead of looking dead while it lasts.
    tokio::spawn(keep_database_current(state.clone()));

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/lookup/{ip}", get(lookup_handler))
        .route("/update", post(update_handler))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    info!("HTTP server listening on {addr}");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

/// Downloads a database when there is none or it is a week old, and retries
/// sooner after a failure.
async fn keep_database_current(state: AppState) {
    loop {
        let outdated = database_age_days(&state.config.database_path)
            .await
            .is_none_or(|age| age >= UPDATE_AFTER_DAYS);

        let mut healthy = state.geoip.is_loaded();
        if outdated || !healthy {
            info!("Database is outdated or missing, updating...");
            match state.update_database().await {
                Ok(()) => {
                    info!("Database updated");
                    healthy = true;
                }
                Err(e) => {
                    error!("Database update failed: {e}");
                    healthy = false;
                }
            }
        }

        sleep(if healthy {
            CHECK_INTERVAL
        } else {
            RETRY_INTERVAL
        })
        .await;
    }
}

async fn database_age_days(path: &std::path::Path) -> Option<u64> {
    let modified = tokio::fs::metadata(path).await.ok()?.modified().ok()?;
    let age = SystemTime::now().duration_since(modified).ok()?;
    Some(age.as_secs() / 86400)
}

/// Ready only once lookups can be answered.
async fn health_handler(State(state): State<AppState>) -> impl IntoResponse {
    let database_loaded = state.geoip.is_loaded();
    let status = if database_loaded {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };

    let body = serde_json::json!({
        "status": if database_loaded { "ok" } else { "starting" },
        "database_loaded": database_loaded,
        "database_age_days": database_age_days(&state.config.database_path).await,
    });

    (status, Json(body))
}

async fn lookup_handler(State(state): State<AppState>, Path(ip_str): Path<String>) -> Response {
    let Ok(ip) = ip_str.parse::<IpAddr>() else {
        return error_response(
            StatusCode::BAD_REQUEST,
            format!("Invalid IP address format: '{ip_str}'"),
        );
    };

    match state.geoip.lookup(ip) {
        Ok(response) => (StatusCode::OK, Json(response)).into_response(),
        Err(e) => {
            let status = match e {
                LookupError::NotLoaded => StatusCode::SERVICE_UNAVAILABLE,
                LookupError::NotFound => StatusCode::NOT_FOUND,
                LookupError::Database(_) => StatusCode::INTERNAL_SERVER_ERROR,
            };
            error_response(status, e.to_string())
        }
    }
}

async fn update_handler(State(state): State<AppState>) -> Response {
    // A request while an update runs leaves it to finish instead of starting
    // a second download.
    let Ok(updating) = state.updating.clone().try_lock_owned() else {
        return (
            StatusCode::ACCEPTED,
            Json(serde_json::json!({
                "status": "update_running",
                "message": "A database update is already running."
            })),
        )
            .into_response();
    };

    info!("Manual database update triggered via HTTP request.");
    tokio::spawn(async move {
        let _updating = updating;
        match state.download_and_load().await {
            Ok(()) => info!("Manual database update completed"),
            Err(e) => error!("Manual database update failed: {e}"),
        }
    });

    (
        StatusCode::ACCEPTED,
        Json(serde_json::json!({
            "status": "update_triggered",
            "message": "Database update has been triggered in the background."
        })),
    )
        .into_response()
}

fn error_response(status: StatusCode, message: String) -> Response {
    (status, Json(serde_json::json!({ "error": message }))).into_response()
}

/// Docker stops the container with SIGTERM; lookups in flight still finish.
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

    warn!("Shutting down after requests in flight finish");
}
