use super::dto::*;
use crate::{
    common::{
        client::ClientInfo,
        cloudinary::Cloudinary,
        email::{EmailService, EmailStatsError},
        event_consumer,
        group_type::GroupType,
        hetzner::{HetznerCloud, HetznerError},
        metric::{MetricPoint, grid_points},
        pagination::{Window, search_params},
        role::{MemberRole, Role},
        wakeup::Wakeup,
    },
    error::{AppError, AppResult, ErrorCode},
    group::{
        member_policy::{self, Caller, Target},
        service::{leave_all_groups, role_from_db},
    },
    identity::{
        auth_events,
        client::AuthServerClient,
        service_api::{
            AccountIdsDto, AccountSecurityStatsDto, AccountSummaryDto, JobBacklogDto, SignInDayDto,
        },
        users, web_session,
    },
    realtime::event::{AccountTopic, AdminTopic, GroupTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    security_settings::dto::SessionInfo,
    state::AppState,
    user::{
        standing::is_superadmin,
        user_agent::{BrowserKind, ClientPlatform, DeviceKind},
    },
};
use chrono::{DateTime, NaiveDate, Utc};
use reqwest::Method;
use serde_json::json;
use sqlx::PgPool;
use std::collections::HashMap;
use uuid::Uuid;

const STATS_WINDOW_DAYS: i32 = 7;
/// The activity that is kept: 28 days, exactly four weeks, so every weekday
/// appears equally often.
const DAILY_ACTIVITY_DAYS: i32 = 28;
const WEEKLY_RHYTHM_WEEKS: i32 = DAILY_ACTIVITY_DAYS / 7;
/// Inactive beyond this; it spans all the activity that is kept.
const ACCOUNT_ACTIVITY_WEEKS: i32 = DAILY_ACTIVITY_DAYS / 7;

/// The server's load over one window, read on every request. CPU and network
/// come from Hetzner, which measures no memory: that comes from the samples
/// the server records itself. The overview polls this, so each open overview
/// costs two Hetzner calls and one read of the samples per poll.
pub async fn read_server_metrics(
    db: &PgPool,
    hetzner: &HetznerCloud,
    range: MetricsRange,
) -> AppResult<ServerMetricsDto> {
    let end = Utc::now();
    let start = end - range.span();

    let (cpu_cores, metrics, memory) = tokio::try_join!(
        async { hetzner.server_cores().await.map_err(hetzner_failure) },
        async {
            hetzner
                .server_metrics(start, end, range.step())
                .await
                .map_err(hetzner_failure)
        },
        read_memory(db, range, start),
    )?;

    Ok(ServerMetricsDto {
        start: start.timestamp(),
        end: end.timestamp(),
        cpu_cores,
        cpu: metrics.cpu,
        network_in: metrics.network_in,
        network_out: metrics.network_out,
        memory: memory.used,
        memory_total_bytes: memory.total_bytes,
    })
}

struct ServerMemory {
    used: Vec<MetricPoint>,
    total_bytes: Option<i64>,
}

/// The mean used memory per step of the window, from the samples the server
/// recorded. Steps are aligned to the epoch, so a window that starts mid-step
/// shows that step from its start.
async fn read_memory(
    db: &PgPool,
    range: MetricsRange,
    start: DateTime<Utc>,
) -> AppResult<ServerMemory> {
    let step_secs = range.step_secs();
    let first_bucket = start.timestamp() / step_secs;

    let rows = sqlx::query!(
        r#"SELECT floor(EXTRACT(EPOCH FROM sampled_at))::bigint / $1::bigint AS "bucket!",
                  AVG(used_bytes)::float8 AS "used_bytes!",
                  MAX(total_bytes) AS "total_bytes!"
           FROM server_memory_samples
           WHERE sampled_at >= to_timestamp($2::bigint)
           GROUP BY 1"#,
        step_secs,
        first_bucket * step_secs,
    )
    .fetch_all(db)
    .await?;

    let total_bytes = rows.iter().map(|row| row.total_bytes).max();
    let used_by_bucket: HashMap<i64, f64> = rows
        .iter()
        .map(|row| (row.bucket, row.used_bytes))
        .collect();

    Ok(ServerMemory {
        used: grid_points(
            first_bucket,
            step_secs,
            MetricsRange::SAMPLES,
            &used_by_bucket,
        ),
        total_bytes,
    })
}

/// Resend's numbers, read on every request. The overview polls them slowly,
/// and the reads share the sending client's rate limiter.
pub async fn read_email_activity(email: &EmailService) -> AppResult<EmailActivityDto> {
    let days = DAILY_ACTIVITY_DAYS.unsigned_abs();
    Ok(email.activity(days).await.map_err(resend_failure)?.into())
}

pub async fn read_email_quota(email: &EmailService) -> AppResult<EmailQuotaDto> {
    Ok(email.monthly_quota().await.map_err(resend_failure)?.into())
}

fn resend_failure(error: EmailStatsError) -> AppError {
    let (code, message) = match error {
        EmailStatsError::NotConfigured => {
            (ErrorCode::ResendNotConfigured, "RESEND_API_KEY is not set.")
        }
        EmailStatsError::KeyRejected => (
            ErrorCode::ResendKeyRejected,
            "Resend refused RESEND_API_KEY; reading metrics needs a full access key.",
        ),
        EmailStatsError::Resend(e) => {
            tracing::error!("Resend API request failed: {e}");
            (
                ErrorCode::ResendUnreachable,
                "The Resend API could not be reached.",
            )
        }
    };
    AppError::Upstream { code, message }
}

fn hetzner_failure(error: HetznerError) -> AppError {
    let (code, message) = match error {
        HetznerError::TokenRejected => (
            ErrorCode::HetznerTokenRejected,
            "Hetzner rejected HETZNER_API_TOKEN.",
        ),
        HetznerError::ServerNotFound => (
            ErrorCode::HetznerServerNotFound,
            "Hetzner knows no server with HETZNER_SERVER_ID.",
        ),
        HetznerError::Http(e) => {
            tracing::error!("Hetzner API request failed: {e}");
            (
                ErrorCode::HetznerUnreachable,
                "The Hetzner API could not be reached.",
            )
        }
    };
    AppError::Upstream { code, message }
}

pub struct SuperAdminService {
    db: PgPool,
    auth_server: AuthServerClient,
    cloudinary: Cloudinary,
    asset_sweep: Wakeup,
    event_broker: redis::Client,
}

impl SuperAdminService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            auth_server: s.auth_server.clone(),
            cloudinary: s.cloudinary.clone(),
            asset_sweep: s.asset_sweep.clone(),
            event_broker: s.event_broker.clone(),
        }
    }

    /// One round trip that scans each large table once.
    pub async fn get_stats(&self) -> AppResult<StatsDto> {
        let row = sqlx::query!(
            r#"SELECT u.total AS "user_count!",
                      u.new_recently AS "new_users!",
                      g.total AS "group_count!", g.new_recently AS "new_groups!",
                      (SELECT COUNT(*) FROM user_roles
                       WHERE tenant_id IS NULL AND role_id = $1) AS "admin_count!",
                      (SELECT COUNT(*) FROM reports
                       WHERE status = 'open' AND NOT automatic) AS "report_count!",
                      (SELECT COUNT(*) FROM reports
                       WHERE status = 'open' AND automatic) AS "media_review_count!"
               FROM (SELECT COUNT(*) AS total,
                            COUNT(*) FILTER (WHERE created_at >= now() - make_interval(days => $2)) AS new_recently
                     FROM users) u,
                    (SELECT COUNT(*) AS total,
                            COUNT(*) FILTER (WHERE created_at >= now() - make_interval(days => $2)) AS new_recently
                     FROM groups) g"#,
            Role::Superadmin.db_id_i32(),
            STATS_WINDOW_DAYS,
        )
        .fetch_one(&self.db)
        .await?;

        Ok(StatsDto {
            user_count: row.user_count,
            admin_count: row.admin_count,
            new_users_this_week: row.new_users,
            group_count: row.group_count,
            new_groups_this_week: row.new_groups,
            report_count: row.report_count,
            media_review_count: row.media_review_count,
        })
    }

    /// The authorization server keeps how accounts sign in, so it counts.
    pub async fn get_account_security(&self) -> AppResult<AccountSecurityDto> {
        let stats: AccountSecurityStatsDto = self
            .auth_server
            .call::<(), _>(Method::GET, "/stats/account-security", None, None)
            .await?;

        Ok(AccountSecurityDto {
            second_factor: SecondFactorBreakdown {
                neither: stats.neither,
                mfa_only: stats.mfa_only,
                passkey_only: stats.passkey_only,
                both: stats.both,
            },
            google: GoogleBreakdown {
                not_linked: stats.google_not_linked,
                linked: stats.google_linked,
                google_only: stats.google_only,
            },
        })
    }

    /// One scan of the accounts against each one's latest app open, served by
    /// the index on `user_activity (user_id, created_at)`.
    pub async fn get_account_activity(&self) -> AppResult<AccountActivityDto> {
        let row = sqlx::query!(
            r#"SELECT COUNT(*) FILTER (WHERE last_open >= now() - interval '1 day') AS "last_day!",
                      COUNT(*) FILTER (WHERE last_open < now() - interval '1 day'
                                         AND last_open >= now() - make_interval(days => $1)) AS "last_week!",
                      COUNT(*) FILTER (WHERE last_open < now() - make_interval(days => $1)) AS "last_four_weeks!",
                      COUNT(*) FILTER (WHERE last_open IS NULL) AS "inactive!"
               FROM users u
               CROSS JOIN LATERAL (SELECT MAX(a.created_at) AS last_open
                                   FROM user_activity a
                                   WHERE a.user_id = u.id AND a.type = 'page:load'
                                     AND a.created_at >= now() - make_interval(weeks => $2)) activity"#,
            STATS_WINDOW_DAYS,
            ACCOUNT_ACTIVITY_WEEKS,
        )
        .fetch_one(&self.db)
        .await?;

        Ok(AccountActivityDto {
            last_day: row.last_day,
            last_week: row.last_week,
            last_four_weeks: row.last_four_weeks,
            inactive: row.inactive,
        })
    }

    /// Growth, usage and sign-ins per day, oldest first, with empty days
    /// included. The sign-ins come from the authorization server, the rest
    /// from here.
    pub async fn get_daily_activity(&self) -> AppResult<Vec<DailyActivityDto>> {
        let sign_ins_path = format!("/stats/sign-ins?days={DAILY_ACTIVITY_DAYS}");
        let sign_ins =
            self.auth_server
                .call::<(), Vec<SignInDayDto>>(Method::GET, &sign_ins_path, None, None);
        let rows = sqlx::query!(
            r#"SELECT d.day AS "day!",
                      COALESCE(u.n, 0) AS "new_users!",
                      COALESCE(g.n, 0) AS "new_groups!",
                      COALESCE(i.n, 0) AS "new_items!",
                      COALESCE(a.app_opens, 0) AS "app_opens!",
                      COALESCE(a.active_users, 0) AS "active_users!"
               FROM (SELECT current_date - offset_days AS day
                     FROM generate_series($1 - 1, 0, -1) AS offset_days) d
               LEFT JOIN (SELECT created_at::date AS day, COUNT(*) AS n FROM users
                          WHERE created_at >= current_date - ($1 - 1)
                          GROUP BY 1) u USING (day)
               LEFT JOIN (SELECT created_at::date AS day, COUNT(*) AS n FROM groups
                          WHERE created_at >= current_date - ($1 - 1)
                          GROUP BY 1) g USING (day)
               LEFT JOIN (SELECT created_at::date AS day, COUNT(*) AS n FROM items
                          WHERE created_at >= current_date - ($1 - 1)
                          GROUP BY 1) i USING (day)
               LEFT JOIN (SELECT created_at::date AS day,
                                 COUNT(*) FILTER (WHERE type = 'page:load') AS app_opens,
                                 COUNT(DISTINCT user_id) AS active_users
                          FROM user_activity
                          WHERE created_at >= current_date - ($1 - 1)
                          GROUP BY 1) a USING (day)
               ORDER BY d.day"#,
            DAILY_ACTIVITY_DAYS,
        )
        .fetch_all(&self.db);

        let (rows, sign_ins) =
            tokio::try_join!(async { rows.await.map_err(AppError::from) }, sign_ins)?;
        let sign_ins: HashMap<NaiveDate, SignInDayDto> =
            sign_ins.into_iter().map(|day| (day.day, day)).collect();

        Ok(rows
            .into_iter()
            .map(|r| {
                let signed_in = sign_ins.get(&r.day);
                DailyActivityDto {
                    day: r.day,
                    new_users: r.new_users,
                    new_groups: r.new_groups,
                    new_items: r.new_items,
                    app_opens: r.app_opens,
                    active_users: r.active_users,
                    sign_ins: signed_in.map_or(0, |d| d.succeeded),
                    failed_sign_ins: signed_in.map_or(0, |d| d.failed),
                }
            })
            .collect())
    }

    /// One scan of the app opens in the window of the daily activity, counted
    /// once by device, once by browser and once by platform. Opens logged
    /// before the platform was stored have none and are left out of it.
    pub async fn get_client_stats(&self) -> AppResult<ClientStatsDto> {
        let rows = sqlx::query!(
            r#"SELECT meta ->> 'device' AS "device: DeviceKind",
                      meta ->> 'browser' AS "browser: BrowserKind",
                      meta ->> 'platform' AS "platform: ClientPlatform",
                      GROUPING(meta ->> 'device') = 0 AS "by_device!",
                      GROUPING(meta ->> 'browser') = 0 AS "by_browser!",
                      COUNT(*) AS "opens!"
               FROM user_activity
               WHERE type = 'page:load'
                 AND created_at >= current_date - ($1 - 1)
               GROUP BY GROUPING SETS ((meta ->> 'device'), (meta ->> 'browser'), (meta ->> 'platform'))"#,
            DAILY_ACTIVITY_DAYS,
        )
        .fetch_all(&self.db)
        .await?;

        let mut devices = DeviceKind::ALL.map(|device| DeviceOpens { device, opens: 0 });
        let mut browsers = BrowserKind::ALL.map(|browser| BrowserOpens { browser, opens: 0 });
        let mut platforms =
            ClientPlatform::ALL.map(|platform| PlatformOpens { platform, opens: 0 });
        for row in rows {
            let entry = if row.by_device {
                devices
                    .iter_mut()
                    .find(|e| Some(e.device) == row.device)
                    .map(|e| &mut e.opens)
            } else if row.by_browser {
                browsers
                    .iter_mut()
                    .find(|e| Some(e.browser) == row.browser)
                    .map(|e| &mut e.opens)
            } else {
                platforms
                    .iter_mut()
                    .find(|e| Some(e.platform) == row.platform)
                    .map(|e| &mut e.opens)
            };
            if let Some(opens) = entry {
                *opens = row.opens;
            }
        }

        Ok(ClientStatsDto {
            devices: devices.into(),
            browsers: browsers.into(),
            platforms: platforms.into(),
        })
    }

    pub async fn get_weekly_rhythm(&self) -> AppResult<WeeklyRhythmDto> {
        let rows = sqlx::query!(
            r#"SELECT EXTRACT(ISODOW FROM local_time)::int AS "weekday!",
                      EXTRACT(HOUR FROM local_time)::int AS "hour!",
                      COUNT(DISTINCT (user_id, local_time::date)) AS "active_users!"
               FROM (SELECT user_id, created_at AT TIME ZONE 'Europe/Berlin' AS local_time
                     FROM user_activity
                     WHERE type = 'page:load'
                       AND created_at >= now() - make_interval(weeks => $1)) opens
               GROUP BY 1, 2"#,
            WEEKLY_RHYTHM_WEEKS,
        )
        .fetch_all(&self.db)
        .await?;

        let mut active_users = [[0; HOURS_PER_DAY]; DAYS_PER_WEEK];
        for row in rows {
            let cell = usize::try_from(row.weekday - 1)
                .ok()
                .zip(usize::try_from(row.hour).ok())
                .and_then(|(day, hour)| active_users.get_mut(day)?.get_mut(hour));
            if let Some(cell) = cell {
                *cell = row.active_users;
            }
        }

        Ok(WeeklyRhythmDto {
            weeks: WEEKLY_RHYTHM_WEEKS,
            active_users,
        })
    }

    /// Whether each scheduled background job keeps up, judged by the rows it should
    /// already have removed. That is what the retention promised in the privacy
    /// policy depends on, and unlike pg_cron's run history (the `cron` schema)
    /// it exists in every environment, including ones without pg_cron. The
    /// authorization server's jobs follow the API's, then the API's handling
    /// of the authorization server's events.
    pub async fn get_background_jobs(&self) -> AppResult<Vec<BackgroundJobDto>> {
        let local = sqlx::query_as!(
            BackgroundJobDto,
            r#"SELECT job AS "job!", overdue AS "overdue_count!" FROM background_job_backlog()"#
        )
        .fetch_all(&self.db);
        let remote = self.auth_server.call::<(), Vec<JobBacklogDto>>(
            Method::GET,
            "/background-jobs",
            None,
            None,
        );
        let (local, remote, event_backlog) = tokio::join!(
            local,
            remote,
            event_consumer::overdue_count(&self.event_broker, auth_events::SUBSCRIPTION)
        );
        let (mut jobs, remote) = (local?, remote?);

        jobs.extend(remote.into_iter().map(|job| BackgroundJobDto {
            job: job.job,
            overdue_count: job.overdue_count,
        }));
        jobs.push(BackgroundJobDto {
            job: "auth-event-consumer".to_owned(),
            // A broker that cannot be asked counts as behind.
            overdue_count: event_backlog.unwrap_or_else(|err| {
                tracing::warn!("Event broker not reachable for the backlog: {err}");
                1
            }),
        });
        Ok(jobs)
    }

    pub async fn list_groups(&self, query: &GroupsQuery) -> AppResult<Window<AdminGroupDto>> {
        let (pattern, search_id) = search_params(query.search.as_deref());
        let group_type = match query.r#type {
            GroupTypeFilter::All => None,
            filter => Some(filter.as_str()),
        };

        let rows_query = sqlx::query_as!(
            AdminGroupRow,
            r#"SELECT g.id, g.name, avatar.public_id AS "avatar_public_id?", g.group_type AS "group_type: GroupType",
                      g.owner_id, g.created_at, g.banned_at, u.email AS owner_email,
                      u.name AS "owner_name!",
                      members.n AS "member_count!", items.n AS "item_count!"
               FROM groups g
               JOIN users u ON u.id = g.owner_id
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               CROSS JOIN LATERAL (SELECT COUNT(*) AS n FROM user_roles WHERE tenant_id = g.id) members
               CROSS JOIN LATERAL (SELECT COUNT(*) AS n FROM items WHERE tenant_id = g.id) items
               WHERE ($1::text IS NULL OR g.name ILIKE $1 OR u.email ILIKE $1 OR g.id = $2)
                 AND ($3::text IS NULL OR g.group_type = $3)
               ORDER BY
                 CASE WHEN $4 = 'name' AND $5 = 'asc' THEN g.name END ASC,
                 CASE WHEN $4 = 'name' AND $5 = 'desc' THEN g.name END DESC,
                 CASE WHEN $4 = 'memberCount' AND $5 = 'asc' THEN members.n END ASC,
                 CASE WHEN $4 = 'memberCount' AND $5 = 'desc' THEN members.n END DESC,
                 CASE WHEN $4 = 'itemCount' AND $5 = 'asc' THEN items.n END ASC,
                 CASE WHEN $4 = 'itemCount' AND $5 = 'desc' THEN items.n END DESC,
                 CASE WHEN $5 = 'asc' THEN g.created_at END ASC,
                 g.created_at DESC,
                 g.id
               LIMIT $6 OFFSET $7"#,
            pattern.as_deref(),
            search_id,
            group_type,
            query.sort.as_str(),
            query.order.as_str(),
            query.limit.get(),
            query.offset.get(),
        )
        .fetch_all(&self.db);

        let count_query = sqlx::query_scalar!(
            r#"SELECT COUNT(*) AS "count!"
               FROM groups g
               JOIN users u ON u.id = g.owner_id
               WHERE ($1::text IS NULL OR g.name ILIKE $1 OR u.email ILIKE $1 OR g.id = $2)
                 AND ($3::text IS NULL OR g.group_type = $3)"#,
            pattern.as_deref(),
            search_id,
            group_type,
        )
        .fetch_one(&self.db);

        let (rows, total) = tokio::try_join!(rows_query, count_query)?;

        let groups = rows
            .into_iter()
            .map(|row| AdminGroupDto::from_row(row, &self.cloudinary))
            .collect();

        Ok(Window {
            items: groups,
            total,
        })
    }

    pub async fn get_group(&self, group_id: Uuid) -> AppResult<AdminGroupDto> {
        let row = sqlx::query_as!(
            AdminGroupRow,
            r#"SELECT g.id, g.name, avatar.public_id AS "avatar_public_id?", g.group_type AS "group_type: GroupType",
                      g.owner_id, g.created_at, g.banned_at, u.email AS owner_email,
                      u.name AS "owner_name!",
                      (SELECT COUNT(*) FROM user_roles WHERE tenant_id = g.id) AS "member_count!",
                      (SELECT COUNT(*) FROM items WHERE tenant_id = g.id) AS "item_count!"
               FROM groups g
               JOIN users u ON u.id = g.owner_id
               LEFT JOIN assets avatar ON avatar.id = g.avatar_id
               WHERE g.id = $1"#,
            group_id,
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(group_not_found)?;

        Ok(AdminGroupDto::from_row(row, &self.cloudinary))
    }

    /// Members keep their memberships and content; the tenant check turns
    /// every request to the group away until the ban is lifted.
    pub async fn ban_group(
        &self,
        group_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // Banning twice keeps the original date.
        let group = sqlx::query!(
            r#"UPDATE groups SET banned_at = COALESCE(banned_at, now())
               WHERE id = $1
               RETURNING name, banned_at AS "banned_at!""#,
            group_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(group_not_found)?;

        SecurityEvent::new(SecurityEventKind::AdminGroupBanned)
            .actor(admin_id)
            .tenant(group_id)
            .client(client)
            .metadata(json!({ "groupName": group.name }))
            .record(&mut *tx)
            .await?;

        publish(
            &mut *tx,
            [
                Notice::group(group_id, GroupTopic::Settings),
                Notice::admin(AdminTopic::Groups),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn unban_group(
        &self,
        group_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let name = sqlx::query_scalar!(
            r#"UPDATE groups SET banned_at = NULL WHERE id = $1 RETURNING name"#,
            group_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(group_not_found)?;

        SecurityEvent::new(SecurityEventKind::AdminGroupUnbanned)
            .actor(admin_id)
            .tenant(group_id)
            .client(client)
            .metadata(json!({ "groupName": name }))
            .record(&mut *tx)
            .await?;

        publish(
            &mut *tx,
            [
                Notice::group(group_id, GroupTopic::Settings),
                Notice::admin(AdminTopic::Groups),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_group(
        &self,
        group_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // Read before the cascade removes them: every member loses the group.
        let members = sqlx::query_scalar!(
            r#"SELECT user_id FROM user_roles WHERE tenant_id = $1"#,
            group_id
        )
        .fetch_all(&mut *tx)
        .await?;

        // Everything in the group cascades with it; the asset sweep deletes
        // the files its items and avatar leave behind.
        let name = sqlx::query_scalar!(
            r#"DELETE FROM groups WHERE id = $1 RETURNING name"#,
            group_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(group_not_found)?;

        SecurityEvent::new(SecurityEventKind::AdminGroupDeleted)
            .actor(admin_id)
            .tenant(group_id)
            .client(client)
            .metadata(json!({ "groupName": name }))
            .record(&mut *tx)
            .await?;

        // The group's own notice reaches the streams of its invite links,
        // which stop opening with it.
        let notices = members
            .into_iter()
            .map(|member| Notice::account(member, AccountTopic::Groups))
            .chain([Notice::group(group_id, GroupTopic::Settings)])
            .chain(Notice::admin_memberships());
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    pub async fn list_users(&self, query: &UsersQuery) -> AppResult<Window<AdminUserDto>> {
        let (pattern, search_id) = search_params(query.search.as_deref());
        let superadmin_role = Role::Superadmin.db_id_i32();

        let rows_query = sqlx::query_as!(
            AdminUserRow,
            r#"SELECT u.id, u.email, u.name AS "name!", u.created_at, u.last_login_at,
                      EXISTS (SELECT 1 FROM user_roles ur
                              WHERE ur.user_id = u.id AND ur.tenant_id IS NULL
                                AND ur.role_id = $4) AS "is_superadmin!",
                      EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id) AS "is_banned!"
               FROM users u
               WHERE ($1::text IS NULL OR u.email ILIKE $1 OR u.id = $2)
                 AND CASE $3
                       WHEN 'active' THEN NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                       WHEN 'banned' THEN EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                       WHEN 'superadmin' THEN EXISTS (SELECT 1 FROM user_roles ur
                                                      WHERE ur.user_id = u.id AND ur.tenant_id IS NULL
                                                        AND ur.role_id = $4)
                       ELSE true
                     END
               ORDER BY
                 CASE WHEN $5 = 'email' AND $6 = 'asc' THEN u.email END ASC,
                 CASE WHEN $5 = 'email' AND $6 = 'desc' THEN u.email END DESC,
                 CASE WHEN $5 = 'lastLoginAt' AND $6 = 'asc' THEN u.last_login_at END ASC NULLS FIRST,
                 CASE WHEN $5 = 'lastLoginAt' AND $6 = 'desc' THEN u.last_login_at END DESC NULLS LAST,
                 CASE WHEN $6 = 'asc' THEN u.created_at END ASC,
                 u.created_at DESC,
                 u.id
               LIMIT $7 OFFSET $8"#,
            pattern.as_deref(),
            search_id,
            query.status.as_str(),
            superadmin_role,
            query.sort.as_str(),
            query.order.as_str(),
            query.limit.get(),
            query.offset.get(),
        )
        .fetch_all(&self.db);

        let count_query = sqlx::query_scalar!(
            r#"SELECT COUNT(*) AS "count!"
               FROM users u
               WHERE ($1::text IS NULL OR u.email ILIKE $1 OR u.id = $2)
                 AND CASE $3
                       WHEN 'active' THEN NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                       WHEN 'banned' THEN EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id)
                       WHEN 'superadmin' THEN EXISTS (SELECT 1 FROM user_roles ur
                                                      WHERE ur.user_id = u.id AND ur.tenant_id IS NULL
                                                        AND ur.role_id = $4)
                       ELSE true
                     END"#,
            pattern.as_deref(),
            search_id,
            query.status.as_str(),
            superadmin_role,
        )
        .fetch_one(&self.db);

        let (rows, total) = tokio::try_join!(rows_query, count_query)?;

        let two_factor = self
            .two_factor_by_account(rows.iter().map(|row| row.id).collect())
            .await?;
        let users = rows
            .into_iter()
            .map(|row| {
                let mfa_enabled = two_factor.get(&row.id).copied().unwrap_or(false);
                AdminUserDto::new(row, mfa_enabled)
            })
            .collect();

        Ok(Window {
            items: users,
            total,
        })
    }

    pub async fn get_user(&self, user_id: Uuid) -> AppResult<AdminUserDto> {
        let row = sqlx::query_as!(
            AdminUserRow,
            r#"SELECT u.id, u.email, u.name AS "name!", u.created_at, u.last_login_at,
                      EXISTS (SELECT 1 FROM user_roles ur
                              WHERE ur.user_id = u.id AND ur.tenant_id IS NULL
                                AND ur.role_id = $2) AS "is_superadmin!",
                      EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id) AS "is_banned!"
               FROM users u
               WHERE u.id = $1"#,
            user_id,
            Role::Superadmin.db_id_i32(),
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("User not found."))?;

        let two_factor = self.two_factor_by_account(vec![row.id]).await?;
        let mfa_enabled = two_factor.get(&row.id).copied().unwrap_or(false);
        Ok(AdminUserDto::new(row, mfa_enabled))
    }

    /// Whether each account has a second factor, as the authorization server
    /// knows it.
    async fn two_factor_by_account(&self, ids: Vec<Uuid>) -> AppResult<HashMap<Uuid, bool>> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let summaries: Vec<AccountSummaryDto> = self
            .auth_server
            .call(
                Method::POST,
                "/accounts/summaries",
                None,
                Some(&AccountIdsDto { ids }),
            )
            .await?;

        Ok(summaries
            .into_iter()
            .map(|summary| (summary.id, summary.mfa_enabled))
            .collect())
    }

    /// The roles offered per group come from the same policy the group admin
    /// UI uses, evaluated with the owner rights every superadmin holds.
    pub async fn get_user_memberships(
        &self,
        user_id: Uuid,
        admin_id: Uuid,
    ) -> AppResult<Vec<UserMembershipDto>> {
        let rows = sqlx::query!(
            r#"SELECT g.id, g.name, g.owner_id, ur.role_id, ur.assigned_at,
                      m.user_id IS NOT NULL AS "muted!"
               FROM user_roles ur
               JOIN groups g ON g.id = ur.tenant_id
               LEFT JOIN group_mutes m ON m.tenant_id = ur.tenant_id AND m.user_id = ur.user_id
               WHERE ur.user_id = $1
               ORDER BY g.name, g.id"#,
            user_id
        )
        .fetch_all(&self.db)
        .await?;

        let caller = superadmin_caller(admin_id);

        rows.into_iter()
            .map(|r| {
                let target = Target {
                    user_id,
                    role: MemberRole::resolve(role_from_db(r.role_id)?, r.owner_id == user_id),
                };
                Ok(UserMembershipDto {
                    group_id: r.id,
                    group_name: r.name,
                    role: target.role,
                    joined_at: r.assigned_at,
                    muted: r.muted,
                    assignable_roles: member_policy::assignable_roles(
                        caller.resolve(r.owner_id, None),
                        target,
                    ),
                })
            })
            .collect()
    }

    pub async fn ban_user(
        &self,
        target_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        if is_superadmin(&self.db, target_id).await? {
            return Err(AppError::bad_request("Admins cannot be banned."));
        }

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"INSERT INTO banned_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING"#,
            target_id
        )
        .execute(&mut *tx)
        .await?;

        SecurityEvent::new(SecurityEventKind::AdminUserBanned)
            .user(target_id)
            .actor(admin_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        // The authorization server ends every session and refuses new ones;
        // the web sessions here end with it.
        self.auth_server
            .execute::<()>(
                Method::PUT,
                &format!("/accounts/{target_id}/suspension"),
                None,
                None,
            )
            .await?;
        web_session::end_for_user(&mut *tx, target_id, None).await?;
        publish(
            &mut *tx,
            [
                security_changed(target_id),
                Notice::admin(AdminTopic::Users),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn unban_user(
        &self,
        target_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(r#"DELETE FROM banned_users WHERE user_id = $1"#, target_id)
            .execute(&mut *tx)
            .await?;

        SecurityEvent::new(SecurityEventKind::AdminUserUnbanned)
            .user(target_id)
            .actor(admin_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        self.auth_server
            .execute::<()>(
                Method::DELETE,
                &format!("/accounts/{target_id}/suspension"),
                None,
                None,
            )
            .await?;
        publish(&mut *tx, [Notice::admin(AdminTopic::Users)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Support for a user who lost both their authenticator and their
    /// recovery codes. The user is told by email, so a reset they did not ask
    /// for cannot go unnoticed.
    pub async fn reset_user_mfa(
        &self,
        target_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        // Turning it off in the settings asks to confirm who the user is
        // first. A taken-over session must not get around that here.
        if target_id == admin_id {
            return Err(AppError::bad_request(
                "Admins cannot reset their own two-factor authentication.",
            ));
        }

        let mut tx = self.db.begin().await?;

        // The authorization server tells the user by email.
        self.auth_server
            .execute::<()>(
                Method::DELETE,
                &format!("/accounts/{target_id}/two-factor"),
                None,
                None,
            )
            .await?;

        SecurityEvent::new(SecurityEventKind::AdminTwoFactorReset)
            .user(target_id)
            .actor(admin_id)
            .client(client)
            .record(&mut *tx)
            .await?;

        publish(
            &mut *tx,
            [
                security_changed(target_id),
                Notice::admin(AdminTopic::Users),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn list_user_sessions(&self, target_id: Uuid) -> AppResult<Vec<SessionInfo>> {
        self.auth_server
            .call::<(), _>(
                Method::GET,
                &format!("/accounts/{target_id}/sessions"),
                None,
                None,
            )
            .await
    }

    /// Ends one session of the user. Superadmins' sessions stay theirs to
    /// end, so one superadmin cannot lock another out.
    pub async fn sign_out_user_session(
        &self,
        target_id: Uuid,
        session_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        if is_superadmin(&self.db, target_id).await? {
            return Err(AppError::bad_request(
                "Admins cannot be signed out by another admin.",
            ));
        }

        self.auth_server
            .execute::<()>(
                Method::DELETE,
                &format!("/accounts/{target_id}/sessions/{session_id}"),
                None,
                None,
            )
            .await?;

        let mut tx = self.db.begin().await?;
        web_session::end_family(&mut *tx, target_id, session_id).await?;

        SecurityEvent::new(SecurityEventKind::AdminDeviceSignedOut)
            .user(target_id)
            .actor(admin_id)
            .client(client)
            .metadata(json!({ "sessionId": session_id }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [security_changed(target_id)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_user(
        &self,
        target_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        if is_superadmin(&self.db, target_id).await? {
            return Err(AppError::forbidden("Admins cannot be deleted."));
        }

        let mut tx = self.db.begin().await?;

        if users::lock_and_check_owns_group(&mut tx, target_id).await? {
            return Err(AppError::bad_request(
                "User owns groups and cannot be deleted.",
            ));
        }

        // The account goes first, so nobody can sign in to what remains if
        // the rest fails; a repeated deletion picks up where it stopped.
        self.auth_server
            .execute::<()>(
                Method::DELETE,
                &format!("/accounts/{target_id}"),
                None,
                None,
            )
            .await?;

        let groups = leave_all_groups(&mut tx, target_id).await?;

        let email = users::forget(&mut tx, target_id)
            .await?
            .ok_or_else(|| AppError::not_found("User not found."))?;

        // The address is all that still says whose account it was.
        SecurityEvent::new(SecurityEventKind::AdminUserDeleted)
            .user(target_id)
            .actor(admin_id)
            .client(client)
            .metadata(json!({ "email": email }))
            .record(&mut *tx)
            .await?;

        publish(
            &mut *tx,
            std::iter::once(security_changed(target_id))
                .chain(
                    groups
                        .into_iter()
                        .map(|group| Notice::group(group, GroupTopic::Members)),
                )
                .chain(Notice::admin_memberships()),
        )
        .await?;
        tx.commit().await?;
        // The profile picture goes with the account.
        self.asset_sweep.wake();

        Ok(())
    }
}

fn group_not_found() -> AppError {
    AppError::not_found("Group not found.")
}

/// Superadmins act with owner rights in every group, whether or not they are
/// a member, so the group's own moderation threshold never applies to them.
pub fn superadmin_caller(admin_id: Uuid) -> Caller {
    Caller {
        user_id: admin_id,
        is_superadmin: true,
        moderate_members_role: Role::User,
        mute_members_role: Role::User,
    }
}

/// Sign-in methods, second factors and sessions show on every device, and an
/// ended session's event stream closes with the notice.
const fn security_changed(user_id: Uuid) -> Notice {
    Notice::account(user_id, AccountTopic::Security)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn admins_cannot_reset_their_own_second_factor() {
        let admin = Uuid::new_v4();
        let client = ClientInfo {
            ip: None,
            user_agent: None,
        };

        let refused = SuperAdminService::from_state(&AppState::for_tests())
            .reset_user_mfa(admin, admin, &client)
            .await;

        assert!(matches!(refused, Err(AppError::BadRequest(_))));
    }
}
