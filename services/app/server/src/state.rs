use crate::{
    agents::limits::AgentLimits,
    announcements::limits::schedule_suggestion_limits,
    common::{
        app_version::AppVersionGate, cloudinary::Cloudinary, email::EmailService, gemini::Gemini,
        generation_limits::GenerationLimits, geoip::GeoIpClient, gotenberg::Gotenberg,
        hetzner::HetznerCloud, open_holidays::OpenHolidays, sealed::SealingKey, wakeup::Wakeup,
    },
    config::Config,
    identity::{client::AuthServerClient, keys::AuthServerKeys},
    items::{limits::solution_limits, solvable::SolvabilityChecks},
    realtime::hub::Hub,
    schedule_editor::limits::schedule_import_limits,
    uploads::draft_limits::file_draft_limits,
};
use anyhow::Context;
use reqwest::Client;
use sqlx::PgPool;
use std::sync::Arc;

/// Separates the key the web sessions are sealed with from every other use of
/// the server's encryption key.
const SESSION_SEALING_CONTEXT: &str = "olauda/web-session/v1";

/// Separates the key the calendar feeds' links are sealed with.
const CALENDAR_FEED_SEALING_CONTEXT: &str = "olauda/calendar-feed/v1";

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: Arc<Config>,
    pub cloudinary: Cloudinary,
    pub gemini: Gemini,
    /// Looks up a visitor's location to preselect a new group's holiday region.
    pub geoip: GeoIpClient,
    /// Assignment solvability checks running in the background.
    pub solvability: SolvabilityChecks,
    pub gotenberg: Gotenberg,
    /// Wakes the worker that converts attached office documents.
    pub conversions: Wakeup,
    /// Wakes the sweep that deletes files nothing uses anymore.
    pub asset_sweep: Wakeup,
    /// Wakes the worker that announces when system announcements start or end.
    pub system_announcement_notices: Wakeup,
    pub hetzner: HetznerCloud,
    pub holidays: OpenHolidays,
    pub email: EmailService,
    /// Verifies access tokens against the authorization server's keys.
    pub auth_keys: AuthServerKeys,
    /// Signs the web app in and manages accounts on the users' behalf.
    pub auth_server: AuthServerClient,
    /// Seals the web sessions' refresh tokens and sign-ins in progress.
    pub sessions: SealingKey,
    /// Seals the links of the members' calendar feeds.
    pub calendar_feeds: SealingKey,
    pub realtime: Hub,
    /// Where other services' events arrive (Redis); connects when used.
    pub event_broker: redis::Client,
    /// How fast AI assistants may act for their users.
    pub agent_limits: AgentLimits,
    /// Heavy rate limits for non-superadmin AI timetable image imports.
    pub schedule_import_limits: GenerationLimits,
    /// Lenient rate limits for non-superadmin AI assignment solution generation.
    pub solution_limits: GenerationLimits,
    /// Rate limits for non-superadmin AI drafts from uploaded files.
    pub file_draft_limits: GenerationLimits,
    /// Rate limits for finding schedule changes in announcements.
    pub schedule_suggestion_limits: GenerationLimits,
    /// The oldest native app versions served, as superadmins set them.
    pub app_versions: AppVersionGate,
}

impl AppState {
    pub fn new(db: PgPool, config: Config) -> anyhow::Result<Self> {
        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .user_agent("olauda-api/v2")
            .build()?;

        let cloudinary = Cloudinary::new(http.clone(), &config);
        let gemini = Gemini::new(
            http.clone(),
            &config.gemini_api_key,
            &config.gemini_generation_api_key,
            &config.outside_services.gemini,
        );
        let geoip = GeoIpClient::new(http.clone(), config.geoip_url.clone());
        let gotenberg = Gotenberg::new(http.clone(), &config.gotenberg_url);
        let hetzner = HetznerCloud::new(
            http.clone(),
            &config.outside_services.hetzner,
            &config.hetzner,
        );
        let holidays = OpenHolidays::new(
            http.clone(),
            &config.outside_services.open_holidays,
            db.clone(),
        );
        let email = EmailService::new(&config.resend_api_key);

        let auth_keys = AuthServerKeys::new(
            http.clone(),
            &config.auth.internal_url,
            &config.auth.issuer,
            &config.api_origin,
        );
        let auth_server = AuthServerClient::new(http, &config.auth);
        let sessions = SealingKey::derive(&config.encryption_key, SESSION_SEALING_CONTEXT);
        let calendar_feeds =
            SealingKey::derive(&config.encryption_key, CALENDAR_FEED_SEALING_CONTEXT);
        let event_broker = redis::Client::open(config.event_broker_url.as_str())
            .context("EVENT_BROKER_URL must be a redis:// URL")?;

        let solvability = SolvabilityChecks::new(db.clone(), cloudinary.clone(), gemini.clone());

        Ok(Self {
            db,
            config: Arc::new(config),
            cloudinary,
            gemini,
            geoip,
            solvability,
            gotenberg,
            conversions: Wakeup::default(),
            asset_sweep: Wakeup::default(),
            system_announcement_notices: Wakeup::default(),
            hetzner,
            holidays,
            email,
            auth_keys,
            auth_server,
            sessions,
            calendar_feeds,
            realtime: Hub::default(),
            event_broker,
            agent_limits: AgentLimits::default(),
            schedule_import_limits: schedule_import_limits(),
            solution_limits: solution_limits(),
            file_draft_limits: file_draft_limits(),
            schedule_suggestion_limits: schedule_suggestion_limits(),
            app_versions: AppVersionGate::default(),
        })
    }
}

#[cfg(test)]
impl AppState {
    /// A state whose database pool connects only when first used.
    pub fn for_tests() -> Self {
        let config = Config::for_tests();
        let db = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy(&config.database_url)
            .expect("valid database URL");

        Self::new(db, config).expect("valid test configuration")
    }
}
