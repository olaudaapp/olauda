//! Client for the internal GeoIP service (`services/geoip/`), used to
//! preselect the school's holiday region when a member creates a group.

use reqwest::Client;
use serde::Deserialize;
use std::{net::IpAddr, time::Duration};

const LOOKUP_TIMEOUT: Duration = Duration::from_millis(500);

#[derive(Debug, Clone, Deserialize)]
pub struct GeoIpLocation {
    pub country_code: Option<String>,
    #[serde(default)]
    pub subdivision: Option<String>,
    #[serde(default)]
    pub subdivisions: Vec<String>,
    pub city: Option<String>,
    #[serde(default)]
    pub is_local: bool,
}

#[derive(Clone, Debug)]
pub struct GeoIpClient {
    http: Client,
    base_url: Option<String>,
}

impl GeoIpClient {
    pub fn new(http: Client, base_url: Option<String>) -> Self {
        let base_url = base_url
            .map(|url| url.trim().trim_end_matches('/').to_owned())
            .filter(|url| !url.is_empty());
        Self { http, base_url }
    }

    /// Resolves a client IP to its country and subdivisions. Returns `None`
    /// when GeoIP is unconfigured, unreachable, or knows nothing about the IP.
    pub async fn lookup(&self, ip: IpAddr) -> Option<GeoIpLocation> {
        let base_url = self.base_url.as_deref()?;
        let url = format!("{base_url}/lookup/{ip}");

        let response = self
            .http
            .get(&url)
            .timeout(LOOKUP_TIMEOUT)
            .send()
            .await
            .ok()?;

        if !response.status().is_success() {
            return None;
        }

        let location = response.json::<GeoIpLocation>().await.ok()?;
        (!location.is_local).then_some(location)
    }
}
