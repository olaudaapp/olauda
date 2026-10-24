//! The authorization server's security events for the superadmins' event
//! log, which the API merges with its own. Pages are cut by keyset on
//! `(created_at, id)` like the API's log, so both halves of a merged page
//! continue from the same position (services/app/server/src/super_admin/event_log).

use crate::{
    common::search::search_params,
    error::AppResult,
    internal::dto::{
        EventPosition, JobBacklogDto, SecurityEventPageDto, SecurityEventRecord,
        SecurityEventSearchDto,
    },
    state::AppState,
};
use chrono::{DateTime, Utc};
use ipnetwork::IpNetwork;
use sqlx::{PgConnection, Postgres, Transaction};
use uuid::Uuid;

/// More than a page of the merged log ever needs from either half.
const MAX_LIMIT: i64 = 101;

pub struct EventLogReader {
    state: AppState,
}

impl EventLogReader {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            state: state.clone(),
        }
    }

    pub async fn page(&self, search: &SecurityEventSearchDto) -> AppResult<SecurityEventPageDto> {
        let filters = Filters::from(search);
        let limit = search.limit.clamp(1, MAX_LIMIT);

        let mut tx = self.begin_planned_per_run().await?;
        let items = if search.newest_first {
            newest_first(&mut tx, &filters, search.after, limit).await?
        } else {
            oldest_first(&mut tx, &filters, search.after, limit).await?
        };
        let total = if search.with_total {
            Some(count(&mut tx, &filters).await?)
        } else {
            None
        };
        tx.commit().await?;

        Ok(SecurityEventPageDto { items, total })
    }

    /// Every filter is optional, so a cached generic plan would scan the whole
    /// table; each statement is planned for its own parameters instead.
    async fn begin_planned_per_run(&self) -> sqlx::Result<Transaction<'static, Postgres>> {
        let mut tx = self.state.db.begin_with("BEGIN READ ONLY").await?;
        sqlx::query!("SELECT set_config('plan_cache_mode', 'force_custom_plan', true)")
            .fetch_one(&mut *tx)
            .await?;
        Ok(tx)
    }

    pub async fn job_backlog(&self) -> AppResult<Vec<JobBacklogDto>> {
        let jobs = sqlx::query_as!(
            JobBacklogDto,
            r#"SELECT job AS "job!", overdue AS "overdue_count!" FROM job_backlog()"#
        )
        .fetch_all(&self.state.db)
        .await?;
        Ok(jobs)
    }
}

struct Filters<'a> {
    user_id: Option<Uuid>,
    category: Option<&'a str>,
    event_type: Option<&'a str>,
    outcome: Option<&'a str>,
    ip: Option<IpNetwork>,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
    pattern: Option<String>,
    search_id: Option<Uuid>,
}

impl<'a> From<&'a SecurityEventSearchDto> for Filters<'a> {
    fn from(search: &'a SecurityEventSearchDto) -> Self {
        let (pattern, search_id) = search_params(search.search.as_deref());
        Self {
            user_id: search.user_id,
            category: search.category.as_deref(),
            event_type: search.event_type.as_deref(),
            outcome: search.outcome.as_deref(),
            ip: search.ip.map(IpNetwork::from),
            from: search.from,
            to: search.to,
            pattern,
            search_id,
        }
    }
}

async fn newest_first(
    conn: &mut PgConnection,
    f: &Filters<'_>,
    after: Option<EventPosition>,
    limit: i64,
) -> sqlx::Result<Vec<SecurityEventRecord>> {
    sqlx::query_as!(
        SecurityEventRecord,
        r#"SELECT e.id, e.event_type AS "event_type!", e.outcome AS "outcome!",
                  e.user_id, u.email AS "user_email?", e.actor_id, a.email AS "actor_email?",
                  host(e.ip_address) AS ip_address, e.user_agent,
                  e.metadata, e.created_at
           FROM security_events e
           LEFT JOIN accounts u ON u.id = e.user_id
           LEFT JOIN accounts a ON a.id = e.actor_id
           WHERE ($1::uuid IS NULL OR e.user_id = $1 OR e.actor_id = $1)
             AND ($2::text IS NULL OR split_part(e.event_type, ':', 1) = $2)
             AND ($3::text IS NULL OR e.event_type = $3)
             AND ($4::text IS NULL OR e.outcome = $4)
             AND ($5::inet IS NULL OR e.ip_address = $5)
             AND ($6::timestamptz IS NULL OR e.created_at >= $6)
             AND ($7::timestamptz IS NULL OR e.created_at < $7)
             AND ($8::text IS NULL
                  OR e.event_type ILIKE $8 OR host(e.ip_address) ILIKE $8
                  OR e.user_agent ILIKE $8 OR e.metadata::text ILIKE $8
                  OR e.user_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR e.actor_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR $9 IN (e.id, e.user_id, e.actor_id))
             AND ($10::timestamptz IS NULL OR (e.created_at, e.id) < ($10, $11::uuid))
           ORDER BY e.created_at DESC, e.id DESC
           LIMIT $12"#,
        f.user_id,
        f.category,
        f.event_type,
        f.outcome,
        f.ip,
        f.from,
        f.to,
        f.pattern.as_deref(),
        f.search_id,
        after.map(|p| p.created_at),
        after.map(|p| p.id),
        limit,
    )
    .fetch_all(conn)
    .await
}

async fn oldest_first(
    conn: &mut PgConnection,
    f: &Filters<'_>,
    after: Option<EventPosition>,
    limit: i64,
) -> sqlx::Result<Vec<SecurityEventRecord>> {
    sqlx::query_as!(
        SecurityEventRecord,
        r#"SELECT e.id, e.event_type AS "event_type!", e.outcome AS "outcome!",
                  e.user_id, u.email AS "user_email?", e.actor_id, a.email AS "actor_email?",
                  host(e.ip_address) AS ip_address, e.user_agent,
                  e.metadata, e.created_at
           FROM security_events e
           LEFT JOIN accounts u ON u.id = e.user_id
           LEFT JOIN accounts a ON a.id = e.actor_id
           WHERE ($1::uuid IS NULL OR e.user_id = $1 OR e.actor_id = $1)
             AND ($2::text IS NULL OR split_part(e.event_type, ':', 1) = $2)
             AND ($3::text IS NULL OR e.event_type = $3)
             AND ($4::text IS NULL OR e.outcome = $4)
             AND ($5::inet IS NULL OR e.ip_address = $5)
             AND ($6::timestamptz IS NULL OR e.created_at >= $6)
             AND ($7::timestamptz IS NULL OR e.created_at < $7)
             AND ($8::text IS NULL
                  OR e.event_type ILIKE $8 OR host(e.ip_address) ILIKE $8
                  OR e.user_agent ILIKE $8 OR e.metadata::text ILIKE $8
                  OR e.user_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR e.actor_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR $9 IN (e.id, e.user_id, e.actor_id))
             AND ($10::timestamptz IS NULL OR (e.created_at, e.id) > ($10, $11::uuid))
           ORDER BY e.created_at ASC, e.id ASC
           LIMIT $12"#,
        f.user_id,
        f.category,
        f.event_type,
        f.outcome,
        f.ip,
        f.from,
        f.to,
        f.pattern.as_deref(),
        f.search_id,
        after.map(|p| p.created_at),
        after.map(|p| p.id),
        limit,
    )
    .fetch_all(conn)
    .await
}

async fn count(conn: &mut PgConnection, f: &Filters<'_>) -> sqlx::Result<i64> {
    sqlx::query_scalar!(
        r#"SELECT COUNT(*) AS "count!"
           FROM security_events e
           WHERE ($1::uuid IS NULL OR e.user_id = $1 OR e.actor_id = $1)
             AND ($2::text IS NULL OR split_part(e.event_type, ':', 1) = $2)
             AND ($3::text IS NULL OR e.event_type = $3)
             AND ($4::text IS NULL OR e.outcome = $4)
             AND ($5::inet IS NULL OR e.ip_address = $5)
             AND ($6::timestamptz IS NULL OR e.created_at >= $6)
             AND ($7::timestamptz IS NULL OR e.created_at < $7)
             AND ($8::text IS NULL
                  OR e.event_type ILIKE $8 OR host(e.ip_address) ILIKE $8
                  OR e.user_agent ILIKE $8 OR e.metadata::text ILIKE $8
                  OR e.user_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR e.actor_id IN (SELECT id FROM accounts WHERE email ILIKE $8)
                  OR $9 IN (e.id, e.user_id, e.actor_id))"#,
        f.user_id,
        f.category,
        f.event_type,
        f.outcome,
        f.ip,
        f.from,
        f.to,
        f.pattern.as_deref(),
        f.search_id,
    )
    .fetch_one(conn)
    .await
}
