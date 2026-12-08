use maxminddb::{geoip2, Reader};
use serde::Serialize;
use std::{
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
    path::Path,
    sync::{Arc, PoisonError, RwLock},
};
use tracing::info;

#[derive(Debug, Serialize, Clone)]
pub struct LookupResponse {
    pub ip: String,
    pub country: Option<String>,
    pub country_code: Option<String>,
    pub subdivision: Option<String>,
    pub subdivisions: Vec<String>,
    pub city: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub timezone: Option<String>,
    pub continent: Option<String>,
    pub continent_code: Option<String>,
    pub postal_code: Option<String>,
    pub is_local: bool,
}

/// Why an address has no location.
#[derive(Debug)]
pub enum LookupError {
    /// No database is loaded yet; the service is still starting.
    NotLoaded,
    /// The database knows nothing about the address.
    NotFound,
    /// The database could not be read.
    Database(String),
}

impl std::fmt::Display for LookupError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NotLoaded => f.write_str("GeoIP database is not loaded yet"),
            Self::NotFound => f.write_str("IP address not found in database"),
            Self::Database(e) => write!(f, "GeoIP lookup failed: {e}"),
        }
    }
}

/// A loaded database, shared by the lookups that use it.
type Database = Arc<Reader<Vec<u8>>>;

#[derive(Clone)]
pub struct GeoIpState {
    reader: Arc<RwLock<Option<Database>>>,
}

impl GeoIpState {
    pub fn new() -> Self {
        Self {
            reader: Arc::new(RwLock::new(None)),
        }
    }

    pub async fn load_database(
        &self,
        path: &Path,
    ) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        info!("Loading GeoIP database from {}", path.display());
        let data = tokio::fs::read(path).await?;
        // Parsing is CPU work, so it runs beside the request workers.
        let reader = tokio::task::spawn_blocking(move || Reader::from_source(data)).await??;

        *self.reader.write().unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(reader));

        info!("GeoIP database loaded");
        Ok(())
    }

    pub fn is_loaded(&self) -> bool {
        self.current().is_some()
    }

    /// The database in use. Lookups hold their own handle, so a reload never
    /// waits for them.
    fn current(&self) -> Option<Database> {
        self.reader
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    pub fn lookup(&self, ip: IpAddr) -> Result<LookupResponse, LookupError> {
        if is_local_address(ip) {
            return Ok(LookupResponse {
                ip: ip.to_string(),
                country: Some("Localhost".to_string()),
                country_code: Some("LO".to_string()),
                subdivision: None,
                subdivisions: Vec::new(),
                city: Some("Localhost".to_string()),
                latitude: Some(0.0),
                longitude: Some(0.0),
                timezone: Some("UTC".to_string()),
                continent: Some("Local".to_string()),
                continent_code: Some("LO".to_string()),
                postal_code: None,
                is_local: true,
            });
        }

        let reader = self.current().ok_or(LookupError::NotLoaded)?;

        let city_data: geoip2::City<'_> = reader
            .lookup(ip)
            .map_err(|e| LookupError::Database(e.to_string()))?
            .decode()
            .map_err(|e| LookupError::Database(e.to_string()))?
            .ok_or(LookupError::NotFound)?;

        let subdivision = city_data
            .subdivisions
            .first()
            .and_then(|s| s.names.english)
            .map(str::to_string);
        let subdivisions = city_data
            .subdivisions
            .iter()
            .filter_map(|s| s.iso_code.map(str::to_string))
            .collect();

        Ok(LookupResponse {
            ip: ip.to_string(),
            country: city_data.country.names.english.map(str::to_string),
            country_code: city_data.country.iso_code.map(str::to_string),
            subdivision,
            subdivisions,
            city: city_data.city.names.english.map(str::to_string),
            latitude: city_data.location.latitude,
            longitude: city_data.location.longitude,
            timezone: city_data.location.time_zone.map(str::to_string),
            continent: city_data.continent.names.english.map(str::to_string),
            continent_code: city_data.continent.code.map(str::to_string),
            postal_code: city_data.postal.code.map(str::to_string),
            is_local: false,
        })
    }
}

/// Addresses that never reach the internet, so no database knows where they
/// are: loopback, private and carrier-grade NAT ranges, link-local and
/// unique-local addresses, and IPv4 addresses written as IPv6.
pub fn is_local_address(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_local_v4(v4),
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(v4) => is_local_v4(v4),
            None => is_local_v6(v6),
        },
    }
}

fn is_local_v4(ip: Ipv4Addr) -> bool {
    let [first, second, ..] = ip.octets();
    let carrier_grade_nat = first == 100 && (64..128).contains(&second);
    ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_unspecified()
        || carrier_grade_nat
}

fn is_local_v6(ip: Ipv6Addr) -> bool {
    let first = ip.segments()[0];
    let unique_local = first & 0xfe00 == 0xfc00;
    let link_local = first & 0xffc0 == 0xfe80;
    ip.is_loopback() || ip.is_unspecified() || unique_local || link_local
}

#[cfg(test)]
mod tests {
    use super::*;

    fn local(ip: &str) -> bool {
        is_local_address(ip.parse().unwrap())
    }

    #[test]
    fn private_and_special_ipv4_ranges_are_local() {
        for ip in [
            "10.1.2.3",
            "172.16.0.1",
            "192.168.1.1",
            "127.0.0.1",
            "169.254.10.10",
            "100.64.0.1",
            "100.127.255.255",
            "0.0.0.0",
        ] {
            assert!(local(ip), "{ip} should be local");
        }
    }

    #[test]
    fn public_ipv4_addresses_are_not_local() {
        for ip in ["8.8.8.8", "100.63.255.255", "100.128.0.0", "172.32.0.1"] {
            assert!(!local(ip), "{ip} should be public");
        }
    }

    #[test]
    fn ipv6_local_ranges_and_mapped_ipv4_are_local() {
        for ip in [
            "::1",
            "::",
            "fc00::1",
            "fd12:3456::1",
            "fe80::1",
            "::ffff:127.0.0.1",
            "::ffff:10.0.0.1",
        ] {
            assert!(local(ip), "{ip} should be local");
        }
    }

    #[test]
    fn public_ipv6_and_mapped_public_ipv4_are_not_local() {
        for ip in ["2001:4860:4860::8888", "::ffff:8.8.8.8"] {
            assert!(!local(ip), "{ip} should be public");
        }
    }
}
