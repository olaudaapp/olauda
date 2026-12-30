//! Failed sign-ins of a recent window for the superadmins' security page:
//! the networks they come from, as rate limits count clients, and the
//! accounts they are aimed at. Both lists hold only what stands out: a
//! student mistyping a password is no anomaly.
//!
//! The page's descriptions name the thresholds
//! (`modules/admin/pages/AdminSecurityPage.vue` in the app client).

use crate::{
    common::geoip::GeoIp,
    error::AppResult,
    internal::dto::{SecurityAnomaliesDto, SuspiciousNetworkDto, TargetedAccountDto},
    state::AppState,
};
use chrono::{DateTime, TimeDelta, Utc};
use futures_util::future::join_all;
use sqlx::PgConnection;

/// The longest window: the security log keeps more, but a page this long
/// already shows every pattern worth acting on.
const MAX_HOURS: i32 = 28 * 24;
/// The most networks and accounts each list shows.
const TOP: i64 = 10;
/// A network stands out with this many failures in the window …
const NETWORK_MIN_FAILURES: i64 = 10;
/// … or failures at this many distinct accounts.
const NETWORK_MIN_ACCOUNTS: i64 = 3;
/// An account stands out once locked, or with this many failures …
const ACCOUNT_MIN_FAILURES: i64 = 5;
/// … from this many distinct addresses.
const ACCOUNT_MIN_ADDRESSES: i64 = 2;

pub struct AnomalyReader {
    state: AppState,
}

impl AnomalyReader {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    pub async fn read(&self, hours: i32) -> AppResult<SecurityAnomaliesDto> {
        let since = Utc::now() - TimeDelta::hours(i64::from(hours.clamp(1, MAX_HOURS)));

        let mut tx = self.state.db.begin_with("BEGIN READ ONLY").await?;
        let totals = totals(&mut tx, since).await?;
        let mut networks = networks(&mut tx, since).await?;
        let accounts = accounts(&mut tx, since).await?;
        tx.commit().await?;

        self.locate(&mut networks).await;

        Ok(SecurityAnomaliesDto {
            since,
            failed_sign_ins: totals.failed_sign_ins,
            failed_second_factors: totals.failed_second_factors,
            lockouts: totals.lockouts,
            stolen_sessions: totals.stolen_sessions,
            networks,
            accounts,
        })
    }

    /// Each lookup may take up to its timeout, so they run side by side.
    async fn locate(&self, networks: &mut [SuspiciousNetworkDto]) {
        let geoip = GeoIp::from_state(&self.state);
        let countries = join_all(networks.iter().map(|network| {
            let geoip = &geoip;
            async move {
                geoip
                    .locate(&network.network)
                    .await
                    .and_then(|location| location.country)
            }
        }))
        .await;
        for (network, country) in networks.iter_mut().zip(countries) {
            network.country = country;
        }
    }
}

struct Totals {
    failed_sign_ins: i64,
    failed_second_factors: i64,
    lockouts: i64,
    stolen_sessions: i64,
}

async fn totals(conn: &mut PgConnection, since: DateTime<Utc>) -> sqlx::Result<Totals> {
    sqlx::query_as!(
        Totals,
        r#"SELECT count(*) FILTER (WHERE event_type = 'auth:sign_in') AS "failed_sign_ins!",
                  count(*) FILTER (WHERE event_type = 'auth:second_factor')
                      AS "failed_second_factors!",
                  count(*) FILTER (WHERE event_type IN ('auth:sign_in_locked',
                                                        'auth:second_factor_locked',
                                                        'auth:reauth_locked')) AS "lockouts!",
                  count(*) FILTER (WHERE event_type = 'auth:refresh_token_reused')
                      AS "stolen_sessions!"
           FROM security_events
           WHERE outcome = 'failure' AND created_at >= $1
             AND event_type IN ('auth:sign_in', 'auth:second_factor', 'auth:sign_in_locked',
                                'auth:second_factor_locked', 'auth:reauth_locked',
                                'auth:refresh_token_reused')"#,
        since
    )
    .fetch_one(conn)
    .await
}

/// Attempts are grouped like rate limits count clients: an IPv4 address, or
/// the /64 an IPv6 address belongs to.
async fn networks(
    conn: &mut PgConnection,
    since: DateTime<Utc>,
) -> sqlx::Result<Vec<SuspiciousNetworkDto>> {
    let rows = sqlx::query!(
        r#"WITH attempts AS (
               SELECT outcome, user_id, created_at, metadata,
                      CASE family(ip_address)
                          WHEN 6 THEN network(set_masklen(ip_address, 64))
                          ELSE network(set_masklen(ip_address, 32))
                      END AS network
               FROM security_events
               WHERE created_at >= $1 AND ip_address IS NOT NULL
                 AND event_type IN ('auth:sign_in', 'auth:second_factor')
           )
           SELECT a.network::text AS "network!",
                  count(*) FILTER (WHERE a.outcome = 'failure') AS "failures!",
                  count(DISTINCT a.user_id) FILTER (WHERE a.outcome = 'failure') AS "accounts!",
                  count(*) FILTER (WHERE a.outcome = 'success') AS "successes!",
                  EXISTS (
                      SELECT 1 FROM network_blocks b
                      WHERE b.network >>= a.network
                        AND (b.expires_at IS NULL OR b.expires_at > now())
                  ) AS "blocked!",
                  max(a.created_at) FILTER (WHERE a.outcome = 'failure')
                      AS "last_attempt_at!"
           FROM attempts a
           GROUP BY a.network
           HAVING count(*) FILTER (WHERE a.outcome = 'failure') >= $2
               OR count(DISTINCT a.user_id) FILTER (WHERE a.outcome = 'failure') >= $3
           -- Blocked ones last, so they never push out one that still gets through.
           ORDER BY "blocked!", "failures!" DESC, max(a.created_at) DESC
           LIMIT $4"#,
        since,
        NETWORK_MIN_FAILURES,
        NETWORK_MIN_ACCOUNTS,
        TOP
    )
    .fetch_all(conn)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| SuspiciousNetworkDto {
            network: row.network,
            failures: row.failures,
            accounts: row.accounts,
            successes: row.successes,
            country: None,
            blocked: row.blocked,
            last_attempt_at: row.last_attempt_at,
        })
        .collect())
}

async fn accounts(
    conn: &mut PgConnection,
    since: DateTime<Utc>,
) -> sqlx::Result<Vec<TargetedAccountDto>> {
    sqlx::query_as!(
        TargetedAccountDto,
        r#"SELECT e.user_id AS "user_id!", a.email AS "email?",
                  count(*) FILTER (WHERE e.event_type IN ('auth:sign_in', 'auth:second_factor'))
                      AS "failures!",
                  count(*) FILTER (WHERE e.event_type IN ('auth:sign_in_locked',
                                                          'auth:second_factor_locked'))
                      AS "lockouts!",
                  max(e.created_at) AS "last_attempt_at!"
           FROM security_events e
           LEFT JOIN accounts a ON a.id = e.user_id
           WHERE e.created_at >= $1 AND e.outcome = 'failure' AND e.user_id IS NOT NULL
             AND e.event_type IN ('auth:sign_in', 'auth:second_factor', 'auth:sign_in_locked',
                                  'auth:second_factor_locked')
           GROUP BY e.user_id, a.email
           HAVING count(*) FILTER (WHERE e.event_type IN ('auth:sign_in_locked',
                                                          'auth:second_factor_locked')) > 0
               OR (count(*) FILTER (WHERE e.event_type IN ('auth:sign_in', 'auth:second_factor'))
                       >= $2
                   AND count(DISTINCT e.ip_address) >= $3)
           ORDER BY "failures!" DESC, max(e.created_at) DESC
           LIMIT $4"#,
        since,
        ACCOUNT_MIN_FAILURES,
        ACCOUNT_MIN_ADDRESSES,
        TOP
    )
    .fetch_all(conn)
    .await
}
