//! What a superadmin should look at right now, for the overview and the
//! [alerts](super::alerts) alike.

use super::{
    background_jobs::read_background_jobs,
    database::read_databases,
    dto::{
        AnomalyRange, AttentionArea, AttentionItemDto, BackgroundJobDto, Concern, DatabasesDto,
        EmailQuotaDto, MetricsRange, ServerMetricsDto, StatsDto,
    },
    network_security::NetworkSecurityService,
    service::{SuperAdminService, read_email_quota, read_server_metrics},
};
use crate::{
    access_control::{self, service::AccessControls},
    common::metric::MetricPoint,
    error::{AppResult, ErrorCode},
    identity::service_api::{DatabaseStatsDto, SecurityAnomaliesDto},
    state::AppState,
};
use chrono::{DateTime, TimeDelta, Utc};

const NETWORK_MIN_FAILURES: i64 = 10;
/// From this share of what the server has on, it is running out.
const NEAR_CAPACITY: f64 = 0.9;
/// Long enough that one busy moment is no overload.
const LOAD_WINDOW: TimeDelta = TimeDelta::minutes(5);
/// The backup runs daily; an hour to spare before it counts as missed.
const BACKUP_INTERVAL: TimeDelta = TimeDelta::hours(25);
/// Connections in use from this share of the limit on leave little room for a burst.
const BUSY: f64 = 0.8;
/// A database that fits in memory serves nearly every read from it.
const MIN_CACHE_HIT_RATIO: f64 = 0.99;
const QUOTA_RUNS_OUT: f64 = 0.8;

/// What the items are drawn from, each part missing where it can't be read.
#[derive(Default)]
struct Sources {
    access: Option<AccessControls>,
    security: Option<SecurityAnomaliesDto>,
    server: Option<ServerMetricsDto>,
    databases: Option<DatabasesDto>,
    jobs: Option<Vec<BackgroundJobDto>>,
    emails: Option<EmailQuotaDto>,
    stats: Option<StatsDto>,
}

/// Everything that needs a look, faults before the work that waits. Each call
/// asks Hetzner, Resend and the authorization server.
pub async fn read(state: &AppState) -> Vec<AttentionItemDto> {
    let admin = SuperAdminService::from_state(state);
    let network_security = NetworkSecurityService::from_state(state);
    let (access, security, server, databases, jobs, emails, stats) = tokio::join!(
        access_control::service::load(&state.db),
        network_security.anomalies(AnomalyRange::Day),
        read_server_metrics(&state.db, &state.hetzner, MetricsRange::Hour),
        read_databases(state),
        read_background_jobs(state),
        read_email_quota(&state.email),
        admin.get_stats(),
    );
    let sources = Sources {
        access: readable("access controls", access),
        security: readable("sign-in anomalies", security),
        server: readable("server metrics", server),
        databases: readable("databases", databases),
        jobs: readable("background jobs", jobs),
        emails: readable("email quota", emails),
        stats: readable("reports", stats),
    };
    items(&sources, Utc::now())
}

fn readable<T>(what: &str, read: AppResult<T>) -> Option<T> {
    read.inspect_err(|e| tracing::warn!("Cannot tell whether the {what} need attention: {e}"))
        .ok()
}

fn items(sources: &Sources, now: DateTime<Utc>) -> Vec<AttentionItemDto> {
    let mut items = Vec::new();
    match &sources.access {
        Some(controls) => items.extend(access_item(controls)),
        None => items.push(unread(Concern::AccessUnread, AttentionArea::Access)),
    }
    match &sources.security {
        Some(anomalies) => items.extend(security_items(anomalies, now)),
        None => items.push(unread(Concern::SecurityUnread, AttentionArea::Security)),
    }
    match &sources.server {
        Some(metrics) => items.extend(server_items(metrics)),
        None => items.push(unread(Concern::ServerUnread, AttentionArea::Server)),
    }
    match &sources.databases {
        Some(databases) => items.extend(database_items(databases, now)),
        None => items.push(unread(Concern::DatabasesUnread, AttentionArea::Databases)),
    }
    match &sources.jobs {
        Some(jobs) => items.extend(job_item(jobs)),
        None => items.push(unread(Concern::JobsUnread, AttentionArea::Jobs)),
    }
    match &sources.emails {
        Some(quota) => items.extend(email_items(quota, now)),
        None => items.push(unread(Concern::EmailsUnread, AttentionArea::Emails)),
    }
    match &sources.stats {
        Some(stats) => items.extend(report_item(stats, now)),
        None => items.push(unread(Concern::ReportsUnread, AttentionArea::Reports)),
    }
    items.sort_by_key(|item| !item.urgent);
    items
}

fn fault(
    concern: Concern,
    area: AttentionArea,
    title: impl Into<String>,
    detail: impl Into<String>,
) -> AttentionItemDto {
    AttentionItemDto {
        concern,
        area,
        title: title.into(),
        detail: Some(detail.into()),
        urgent: true,
    }
}

/// What can't be read needs a look as well.
fn unread(concern: Concern, area: AttentionArea) -> AttentionItemDto {
    let what = match area {
        AttentionArea::Access => "Access",
        AttentionArea::Security => "Security",
        AttentionArea::Server => "Server",
        AttentionArea::Databases => "Databases",
        AttentionArea::Jobs => "Background Jobs",
        AttentionArea::Emails => "Emails",
        AttentionArea::Reports => "Reports",
    };
    AttentionItemDto {
        concern,
        area,
        title: format!("{what} couldn’t be loaded"),
        detail: None,
        urgent: true,
    }
}

fn access_item(controls: &AccessControls) -> Option<AttentionItemDto> {
    // Shutdown closes sign-ups as well, so it is the one worth telling.
    if controls.shutdown {
        return Some(fault(
            Concern::Shutdown,
            AttentionArea::Access,
            "Shutdown is on",
            "Only superadmins can use Olauda",
        ));
    }
    controls.registration_paused.then(|| {
        fault(
            Concern::RegistrationPaused,
            AttentionArea::Access,
            "Sign-ups are paused",
            "Nobody can create an account",
        )
    })
}

fn security_items(anomalies: &SecurityAnomaliesDto, now: DateTime<Utc>) -> Vec<AttentionItemDto> {
    let mut items = Vec::new();
    // Networks that still get through and mostly fail. A school's shared
    // address sees typos all day, but far more sign-ins that work.
    let attacks: Vec<_> = anomalies
        .networks
        .iter()
        .filter(|network| {
            !network.blocked
                && network.failures >= NETWORK_MIN_FAILURES
                && network.failures > network.successes
        })
        .collect();
    if let Some(latest) = attacks.iter().map(|network| network.last_attempt_at).max() {
        let failures: i64 = attacks.iter().map(|network| network.failures).sum();
        let successes: i64 = attacks.iter().map(|network| network.successes).sum();
        let got_in = match successes {
            0 => "none".to_owned(),
            count => count.to_string(),
        };
        // No address: this also goes out as a push and an email.
        let title = match attacks.len() {
            1 => "A network keeps failing to sign in".to_owned(),
            count => format!("{count} networks keep failing to sign in"),
        };
        items.push(fault(
            Concern::Attack,
            AttentionArea::Security,
            title,
            format!(
                "{}, the last {}, {got_in} got in",
                counted(failures, "failure"),
                from_now(latest, now)
            ),
        ));
    }
    if anomalies.stolen_sessions > 0 {
        items.push(fault(
            Concern::StolenSessions,
            AttentionArea::Security,
            format!(
                "{} in the last 24 hours",
                counted(anomalies.stolen_sessions, "stolen session")
            ),
            "A used token came back, so the session was ended",
        ));
    }
    items
}

fn server_items(metrics: &ServerMetricsDto) -> Vec<AttentionItemDto> {
    let mut items = Vec::new();
    if metrics.load.is_none() {
        let reason = match metrics.load_error {
            Some(ErrorCode::HetznerTokenRejected) => {
                "Hetzner rejects the API token. Check HETZNER_API_TOKEN of the API."
            }
            Some(ErrorCode::HetznerServerNotFound) => {
                "Hetzner knows no server with this ID. Check HETZNER_SERVER_ID of the API."
            }
            _ => "The Hetzner API can’t be reached right now.",
        };
        items.push(fault(
            Concern::ServerLoad,
            AttentionArea::Server,
            "CPU and network can’t be read",
            reason,
        ));
    }

    let cpu = metrics
        .load
        .as_ref()
        .and_then(|load| recent_average(&load.cpu, metrics.end))
        .map(|percent| percent / 100.0);
    let memory = recent_average(&metrics.memory, metrics.end)
        .zip(metrics.memory_total_bytes)
        .and_then(|(used, total)| share(used, total));
    let disk = metrics
        .disk
        .as_ref()
        .and_then(|disk| share(disk.used_bytes as f64, disk.total_bytes));
    let space_left = metrics
        .disk
        .as_ref()
        .map_or(0, |disk| disk.total_bytes.saturating_sub(disk.used_bytes));
    for (concern, name, used, detail) in [
        (
            Concern::Cpu,
            "CPU",
            cpu,
            "Over the last 5 minutes".to_owned(),
        ),
        (
            Concern::Memory,
            "Memory",
            memory,
            "Over the last 5 minutes".to_owned(),
        ),
        (
            Concern::Disk,
            "Disk",
            disk,
            format!("{} left", gigabytes(space_left)),
        ),
    ] {
        if let Some(used) = used.filter(|used| *used >= NEAR_CAPACITY) {
            items.push(fault(
                concern,
                AttentionArea::Server,
                format!("{name} is at {}", percent(used)),
                detail,
            ));
        }
    }
    items
}

/// The mean of what was measured last; `None` when nothing was lately,
/// however much was before.
fn recent_average(points: &[MetricPoint], end: i64) -> Option<f64> {
    let recent: Vec<f64> = points
        .iter()
        .filter(|point| point.timestamp >= end - LOAD_WINDOW.num_seconds())
        .filter_map(|point| point.value)
        .collect();
    (!recent.is_empty()).then(|| recent.iter().sum::<f64>() / recent.len() as f64)
}

/// What makes the items of one database its own.
struct DatabaseConcerns {
    name: &'static str,
    backup: Concern,
    connections: Concern,
    pool: Concern,
    cache_hits: Concern,
}

const APP_DATABASE: DatabaseConcerns = DatabaseConcerns {
    name: "API database",
    backup: Concern::AppBackup,
    connections: Concern::AppConnections,
    pool: Concern::AppPool,
    cache_hits: Concern::AppCacheHits,
};
const AUTH_DATABASE: DatabaseConcerns = DatabaseConcerns {
    name: "Authorization Server database",
    backup: Concern::AuthBackup,
    connections: Concern::AuthConnections,
    pool: Concern::AuthPool,
    cache_hits: Concern::AuthCacheHits,
};

fn database_items(databases: &DatabasesDto, now: DateTime<Utc>) -> Vec<AttentionItemDto> {
    [
        (&databases.app, APP_DATABASE),
        (&databases.auth, AUTH_DATABASE),
    ]
    .into_iter()
    .flat_map(|(stats, concerns)| {
        database_problems(stats, &concerns, now)
            .into_iter()
            .map(move |(concern, title)| {
                fault(concern, AttentionArea::Databases, title, concerns.name)
            })
    })
    .collect()
}

fn database_problems(
    stats: &DatabaseStatsDto,
    concerns: &DatabaseConcerns,
    now: DateTime<Utc>,
) -> Vec<(Concern, String)> {
    let mut problems = Vec::new();
    match &stats.latest_backup {
        None => problems.push((concerns.backup, "No backup was recorded yet".to_owned())),
        Some(backup) if now - backup.completed_at > BACKUP_INTERVAL => problems.push((
            concerns.backup,
            "The last backup is more than a day old".to_owned(),
        )),
        Some(_) => {}
    }
    if is_busy(stats.connections, stats.max_connections) {
        problems.push((
            concerns.connections,
            format!(
                "{} of {} connections are in use",
                stats.connections, stats.max_connections
            ),
        ));
    }
    let pool = &stats.pool;
    let pool_used = pool.size.saturating_sub(pool.idle);
    if is_busy(i64::from(pool_used), i64::from(pool.max)) {
        problems.push((
            concerns.pool,
            format!(
                "{pool_used} of {} connections in the pool are in use",
                pool.max
            ),
        ));
    }
    if let Some(ratio) = stats
        .cache_hit_ratio
        .filter(|ratio| *ratio < MIN_CACHE_HIT_RATIO)
    {
        problems.push((
            concerns.cache_hits,
            format!("Only {} of reads are served from memory", percent(ratio)),
        ));
    }
    problems
}

fn is_busy(used: i64, limit: i64) -> bool {
    share(used as f64, limit).is_some_and(|share| share >= BUSY)
}

fn job_item(jobs: &[BackgroundJobDto]) -> Option<AttentionItemDto> {
    let behind: Vec<&str> = jobs
        .iter()
        .filter(|job| job.overdue_count > 0)
        .map(|job| job.label.as_str())
        .collect();
    let title = match behind.len() {
        0 => return None,
        1 => "1 background job is behind".to_owned(),
        count => format!("{count} background jobs are behind"),
    };
    Some(fault(
        Concern::Jobs,
        AttentionArea::Jobs,
        title,
        behind.join(", "),
    ))
}

fn email_items(quota: &EmailQuotaDto, now: DateTime<Utc>) -> Vec<AttentionItemDto> {
    let used_up = |used: u32, limit: Option<u32>| {
        share(f64::from(used), i64::from(limit?)).filter(|share| *share >= QUOTA_RUNS_OUT)
    };
    let mut items = Vec::new();
    if let Some(month) = used_up(quota.used, quota.limit) {
        let resets = quota
            .resets_at
            .parse::<DateTime<Utc>>()
            .map(|at| format!("Starts over {}", from_now(at, now)))
            .unwrap_or_default();
        items.push(AttentionItemDto {
            detail: Some(resets).filter(|resets| !resets.is_empty()),
            ..fault(
                Concern::EmailsMonth,
                AttentionArea::Emails,
                format!("{} of this month’s emails are used", percent(month)),
                "",
            )
        });
    }
    if let Some(day) = quota
        .daily
        .as_ref()
        .and_then(|daily| used_up(daily.used, Some(daily.limit)))
    {
        items.push(fault(
            Concern::EmailsDay,
            AttentionArea::Emails,
            format!("{} of today’s emails are used", percent(day)),
            "Beyond the limit, nobody gets a sign-in code",
        ));
    }
    items
}

fn report_item(stats: &StatsDto, now: DateTime<Utc>) -> Option<AttentionItemDto> {
    (stats.report_count > 0).then(|| AttentionItemDto {
        concern: Concern::Reports,
        area: AttentionArea::Reports,
        title: format!("{} to decide", counted(stats.report_count, "report")),
        detail: stats
            .oldest_report_at
            .map(|at| format!("The oldest came in {}", from_now(at, now))),
        urgent: false,
    })
}

/// `None` without a limit.
fn share(used: f64, limit: i64) -> Option<f64> {
    (limit > 0).then(|| (used / limit as f64).min(1.0))
}

/// Rounded down, so a limit only counts as reached when it is.
fn percent(share: f64) -> String {
    format!("{}%", (share * 100.0).floor())
}

fn gigabytes(bytes: i64) -> String {
    format!("{:.1} GB", bytes as f64 / f64::from(1 << 30))
}

/// “1 report”, “4 reports”.
fn counted(count: i64, one: &str) -> String {
    format!("{count} {one}{}", if count == 1 { "" } else { "s" })
}

/// “5 minutes ago”, “in 2 days”: how far a moment is from now, rounded down.
fn from_now(at: DateTime<Utc>, now: DateTime<Utc>) -> String {
    let distance = (at - now).abs();
    let (count, unit) = match distance {
        d if d.num_days() > 0 => (d.num_days(), "day"),
        d if d.num_hours() > 0 => (d.num_hours(), "hour"),
        d if d.num_minutes() > 0 => (d.num_minutes(), "minute"),
        _ => return "just now".to_owned(),
    };
    let distance = counted(count, unit);
    if at > now {
        format!("in {distance}")
    } else {
        format!("{distance} ago")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        identity::service_api::{ConnectionPoolDto, DatabaseBackupDto, SuspiciousNetworkDto},
        super_admin::dto::{DailyEmailQuotaDto, DiskUsageDto, ServerLoadDto},
    };

    fn now() -> DateTime<Utc> {
        "2026-12-30T12:00:00Z".parse().unwrap()
    }

    /// Nothing to say about any of it.
    fn healthy() -> Sources {
        Sources {
            access: Some(AccessControls {
                registration_paused: false,
                shutdown: false,
                min_ios_version: None,
                min_android_version: None,
            }),
            security: Some(anomalies(Vec::new())),
            server: Some(metrics()),
            databases: Some(DatabasesDto {
                app: database(),
                auth: database(),
            }),
            jobs: Some(vec![job("Files on Cloudinary", 0)]),
            emails: Some(quota()),
            stats: Some(stats(0)),
        }
    }

    fn anomalies(networks: Vec<SuspiciousNetworkDto>) -> SecurityAnomaliesDto {
        SecurityAnomaliesDto {
            since: now() - TimeDelta::days(1),
            failed_sign_ins: 40,
            failed_second_factors: 0,
            lockouts: 0,
            stolen_sessions: 0,
            networks,
            accounts: Vec::new(),
        }
    }

    fn network(failures: i64, successes: i64, minutes_ago: i64) -> SuspiciousNetworkDto {
        SuspiciousNetworkDto {
            network: "203.0.113.7/32".to_owned(),
            failures,
            accounts: 6,
            successes,
            country: None,
            blocked: false,
            last_attempt_at: now() - TimeDelta::minutes(minutes_ago),
        }
    }

    fn metrics() -> ServerMetricsDto {
        ServerMetricsDto {
            start: 0,
            end: 3600,
            load: Some(ServerLoadDto {
                cores: 4,
                cpu: Vec::new(),
                network_in: Vec::new(),
                network_out: Vec::new(),
            }),
            load_error: None,
            memory: Vec::new(),
            memory_total_bytes: Some(100),
            disk: None,
        }
    }

    fn database() -> DatabaseStatsDto {
        DatabaseStatsDto {
            size_bytes: 1,
            growth_bytes: None,
            connections: 10,
            max_connections: 100,
            pool: ConnectionPoolDto {
                size: 4,
                idle: 2,
                max: 10,
            },
            cache_hit_ratio: Some(0.999),
            tables: Vec::new(),
            slow_queries: None,
            latest_backup: Some(backup(24)),
        }
    }

    fn backup(hours_ago: i64) -> DatabaseBackupDto {
        DatabaseBackupDto {
            size_bytes: 1,
            completed_at: now() - TimeDelta::hours(hours_ago),
        }
    }

    fn job(label: &str, overdue_count: i64) -> BackgroundJobDto {
        BackgroundJobDto {
            job: label.to_lowercase(),
            label: label.to_owned(),
            rule: None,
            overdue_count,
        }
    }

    fn quota() -> EmailQuotaDto {
        EmailQuotaDto {
            used: 10,
            limit: Some(3000),
            resets_at: "2027-01-01T12:00:00Z".to_owned(),
            daily: None,
        }
    }

    fn stats(report_count: i64) -> StatsDto {
        StatsDto {
            user_count: 1,
            new_users_this_week: 0,
            group_count: 1,
            new_groups_this_week: 0,
            report_count,
            oldest_report_at: Some(now() - TimeDelta::hours(30)),
        }
    }

    fn concerns(sources: &Sources) -> Vec<Concern> {
        items(sources, now())
            .into_iter()
            .map(|item| item.concern)
            .collect()
    }

    fn texts(sources: &Sources) -> (String, String) {
        let item = items(sources, now()).remove(0);
        (item.title, item.detail.unwrap_or_default())
    }

    #[test]
    fn has_nothing_to_say_while_all_is_well() {
        assert_eq!(concerns(&healthy()), []);
    }

    #[test]
    fn what_cannot_be_read_needs_a_look_too() {
        let unread = concerns(&Sources::default());
        assert_eq!(unread.len(), 7);
        assert_eq!(unread[2], Concern::ServerUnread);
    }

    #[test]
    fn tells_of_a_shutdown_rather_than_of_the_sign_ups_it_closes() {
        let mut sources = healthy();
        let access = sources.access.as_mut().unwrap();
        access.registration_paused = true;
        assert_eq!(concerns(&sources), [Concern::RegistrationPaused]);
        sources.access.as_mut().unwrap().shutdown = true;
        assert_eq!(concerns(&sources), [Concern::Shutdown]);
    }

    #[test]
    fn puts_faults_before_reports_that_wait() {
        let sources = Sources {
            jobs: Some(vec![job("Files on Cloudinary", 2), job("Tasks", 0)]),
            stats: Some(stats(2)),
            ..healthy()
        };
        assert_eq!(concerns(&sources), [Concern::Jobs, Concern::Reports]);
        assert_eq!(texts(&sources).1, "Files on Cloudinary");

        let sources = Sources {
            stats: Some(stats(1)),
            ..healthy()
        };
        assert_eq!(
            texts(&sources),
            (
                "1 report to decide".to_owned(),
                "The oldest came in 1 day ago".to_owned()
            )
        );
    }

    #[test]
    fn tells_what_all_attacking_networks_did_together() {
        let sources = Sources {
            security: Some(anomalies(vec![network(40, 0, 1200), network(15, 2, 2)])),
            ..healthy()
        };
        assert_eq!(
            texts(&sources),
            (
                "2 networks keep failing to sign in".to_owned(),
                "55 failures, the last 2 minutes ago, 2 got in".to_owned()
            )
        );
    }

    #[test]
    fn leaves_out_blocked_networks_a_few_typos_and_a_schools_address() {
        let blocked = SuspiciousNetworkDto {
            blocked: true,
            ..network(40, 0, 5)
        };
        let sources = Sources {
            security: Some(anomalies(vec![
                blocked,
                network(4, 0, 5),
                network(15, 300, 5),
            ])),
            ..healthy()
        };
        assert_eq!(concerns(&sources), []);
    }

    #[test]
    fn reports_stolen_sessions() {
        let sources = Sources {
            security: Some(SecurityAnomaliesDto {
                stolen_sessions: 1,
                ..anomalies(Vec::new())
            }),
            ..healthy()
        };
        assert_eq!(concerns(&sources), [Concern::StolenSessions]);
        assert_eq!(texts(&sources).0, "1 stolen session in the last 24 hours");
    }

    #[test]
    fn goes_by_the_load_of_the_last_minutes() {
        let point = |timestamp, value| MetricPoint {
            timestamp,
            value: Some(value),
        };
        let mut server = metrics();
        // Long ago, and then one busy moment.
        server.load.as_mut().unwrap().cpu = vec![point(100, 99.0), point(3500, 20.0)];
        server.memory = vec![point(3400, 92.0), point(3500, 94.0)];
        server.disk = Some(DiskUsageDto {
            used_bytes: 95 << 30,
            total_bytes: 100 << 30,
        });
        let sources = Sources {
            server: Some(server),
            ..healthy()
        };
        let found: Vec<_> = items(&sources, now())
            .into_iter()
            .map(|item| (item.title, item.detail.unwrap_or_default()))
            .collect();
        assert_eq!(
            found,
            [
                ("Memory is at 93%".into(), "Over the last 5 minutes".into()),
                ("Disk is at 95%".into(), "5.0 GB left".into())
            ]
        );
    }

    #[test]
    fn reports_metrics_it_cannot_get_and_why() {
        let sources = Sources {
            server: Some(ServerMetricsDto {
                load: None,
                load_error: Some(ErrorCode::HetznerTokenRejected),
                ..metrics()
            }),
            ..healthy()
        };
        assert_eq!(concerns(&sources), [Concern::ServerLoad]);
        assert!(texts(&sources).1.contains("HETZNER_API_TOKEN"));
    }

    #[test]
    fn notices_a_database_without_a_recent_backup_or_room() {
        let sources = Sources {
            databases: Some(DatabasesDto {
                app: DatabaseStatsDto {
                    latest_backup: Some(backup(26)),
                    cache_hit_ratio: Some(0.95),
                    ..database()
                },
                auth: DatabaseStatsDto {
                    latest_backup: None,
                    connections: 80,
                    pool: ConnectionPoolDto {
                        size: 10,
                        idle: 2,
                        max: 10,
                    },
                    cache_hit_ratio: None,
                    ..database()
                },
            }),
            ..healthy()
        };
        assert_eq!(
            concerns(&sources),
            [
                Concern::AppBackup,
                Concern::AppCacheHits,
                Concern::AuthBackup,
                Concern::AuthConnections,
                Concern::AuthPool,
            ]
        );
        assert_eq!(texts(&sources).1, "API database");
    }

    #[test]
    fn watches_the_emails_of_the_month_and_of_the_day() {
        let month = Sources {
            emails: Some(EmailQuotaDto {
                used: 2500,
                ..quota()
            }),
            ..healthy()
        };
        assert_eq!(
            texts(&month),
            (
                "83% of this month’s emails are used".to_owned(),
                "Starts over in 2 days".to_owned()
            )
        );
        let day = Sources {
            emails: Some(EmailQuotaDto {
                daily: Some(DailyEmailQuotaDto {
                    used: 95,
                    limit: 100,
                }),
                ..quota()
            }),
            ..healthy()
        };
        assert_eq!(concerns(&day), [Concern::EmailsDay]);
    }
}
