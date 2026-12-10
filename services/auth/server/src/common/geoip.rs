//! Where an address is, as the GeoIP service (services/geoip) knows it.

use super::account::IpLocation;
use crate::state::AppState;
use std::time::Duration;

/// A lookup is a nicety on a page that waits for it, so it gives up quickly.
const LOOKUP_TIMEOUT: Duration = Duration::from_millis(500);

#[derive(Clone)]
pub struct GeoIp {
    http: reqwest::Client,
    url: String,
}

impl GeoIp {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            http: state.http.clone(),
            url: state.config.geoip_service_url.clone(),
        }
    }

    /// The city and country of `ip`, which may carry a prefix length as
    /// Postgres writes addresses. `None` when the service doesn't know it or
    /// can't be reached.
    pub async fn locate(&self, ip: &str) -> Option<IpLocation> {
        let address = ip.split('/').next().unwrap_or(ip);

        let response = self
            .http
            .get(format!("{}/lookup/{address}", self.url))
            .timeout(LOOKUP_TIMEOUT)
            .send()
            .await
            .ok()?;

        if !response.status().is_success() {
            return None;
        }

        // The GeoIP service answers with more fields; only these two are kept.
        response.json::<IpLocation>().await.ok()
    }
}
