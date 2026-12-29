use super::dto::*;
use crate::{
    common::{pagination::SortOrder, search::search_params},
    error::AppResult,
    identity::{
        client::AuthServerClient,
        service_api::{
            EventPosition, SecurityEventPageDto, SecurityEventRecord, SecurityEventSearchDto,
        },
    },
    security_log::Outcome,
    state::AppState,
};
use chrono::{DateTime, Utc};
use ipnetwork::IpNetwork;
use reqwest::Method;
use serde_json::Value;
use sqlx::{PgConnection, PgPool, Postgres, Transaction};
use std::cmp::Reverse;
use uuid::Uuid;

const PAGE_SIZE: i64 = 50;

/// The security audit log and the activity log as one timeline, read through
/// the `event_log` view.
///
/// Pages are cut by keyset on `(created_at, id)` rather than by offset: new
/// entries keep arriving at the head of the log, which would shift every
/// offset under a reader scrolling through it, and a keyset stays as fast on
/// the last page as on the first. Each direction has its own query, so both
/// can walk the index instead of sorting every matching entry for each page.
///
/// Every filter is optional (`$n IS NULL OR …`), so a single generic plan
/// would have to serve all of their combinations and ends up scanning both
/// tables in full, about a thousand times slower than walking the index.
/// Postgres moves a prepared statement to a generic plan once it has run a few
/// times, so the log's queries run in transactions that turn this off.
///
/// A search has to look at every entry it does not match. It reads the
/// metadata as text, which also matches its keys, since taking the JSON apart
/// costs several times as much; accounts and groups are matched through their
/// ids, not joined for each entry.
///
/// Sign-in and credential events are the authorization server's. It pages
/// them by the same keyset, so a page takes up to a page from each side,
/// merges them and cuts there; the next page goes on from the last entry
/// shown on both sides alike.
pub struct EventLogService {
    db: PgPool,
    auth_server: AuthServerClient,
}

impl EventLogService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            auth_server: s.auth_server.clone(),
        }
    }

    pub async fn page(&self, query: &EventLogQuery) -> AppResult<EventLogPage> {
        let filters = Filters::from(query);
        // One more than a page tells whether another one follows.
        let fetch_limit = PAGE_SIZE + 1;

        let entries = async {
            let mut tx = self.begin_planned_per_run().await?;
            let entries = match query.order {
                SortOrder::Desc => {
                    Self::newest_first(&mut tx, &filters, query.cursor, fetch_limit).await?
                }
                SortOrder::Asc => {
                    Self::oldest_first(&mut tx, &filters, query.cursor, fetch_limit).await?
                }
            };
            tx.commit().await?;
            Ok::<_, sqlx::Error>(entries)
        };
        let total = async {
            if query.cursor.is_some() {
                return Ok(None);
            }
            let mut tx = self.begin_planned_per_run().await?;
            let total = Self::count(&mut tx, &filters).await?;
            tx.commit().await?;
            Ok::<_, sqlx::Error>(Some(total))
        };
        let (local, total, remote) = tokio::try_join!(
            async { Ok(entries.await?) },
            async { Ok(total.await?) },
            self.auth_server_page(query, fetch_limit),
        )?;

        let mut items = merge(local, remote.items, query.order);
        let total = total.map(|local| local + remote.total.unwrap_or(0));

        let next_cursor = if items.len() > PAGE_SIZE as usize {
            items.truncate(PAGE_SIZE as usize);
            items.last().map(EventLogEntryDto::cursor)
        } else {
            None
        };

        Ok(EventLogPage {
            items,
            next_cursor,
            total,
        })
    }

    /// The authorization server's half of the page. Groups and the activity
    /// log are the API's alone, so a filter on either leaves it out.
    async fn auth_server_page(
        &self,
        query: &EventLogQuery,
        limit: i64,
    ) -> AppResult<SecurityEventPageDto> {
        if query.source == Some(EventSource::Activity) || query.group_id.is_some() {
            return Ok(SecurityEventPageDto {
                items: Vec::new(),
                total: Some(0),
            });
        }
        let search = SecurityEventSearchDto {
            user_id: query.user_id,
            category: query.category().map(str::to_owned),
            event_type: query.event_type().map(str::to_owned),
            outcome: query.outcome.map(|o| o.as_str().to_owned()),
            ip: query.ip,
            from: query.from,
            to: query.to,
            search: query.search.clone(),
            newest_first: matches!(query.order, SortOrder::Desc),
            after: query.cursor.map(|c| EventPosition {
                created_at: c.created_at,
                id: c.id,
            }),
            limit,
            with_total: query.cursor.is_none(),
        };
        self.auth_server
            .call(Method::POST, "/events/search", None, Some(&search))
            .await
    }

    /// A read-only transaction in which every statement is planned for the
    /// parameters it runs with, never from a cached generic plan.
    async fn begin_planned_per_run(&self) -> sqlx::Result<Transaction<'static, Postgres>> {
        let mut tx = self.db.begin_with("BEGIN READ ONLY").await?;
        sqlx::query!("SELECT set_config('plan_cache_mode', 'force_custom_plan', true)")
            .fetch_one(&mut *tx)
            .await?;
        Ok(tx)
    }

    async fn newest_first(
        conn: &mut PgConnection,
        f: &Filters<'_>,
        cursor: Option<EventCursor>,
        limit: i64,
    ) -> sqlx::Result<Vec<EventLogEntryDto>> {
        sqlx::query_as!(
            EventLogEntryDto,
            r#"SELECT l.id AS "id!", l.source AS "source!: EventSource", l.type AS "type!",
                      l.outcome AS "outcome: Outcome",
                      l.user_id, u.email AS "user_email?", l.actor_id, a.email AS "actor_email?",
                      l.group_id, g.name AS "group_name?",
                      host(l.ip_address) AS ip_address, l.user_agent,
                      l.metadata AS "metadata!", l.created_at AS "created_at!"
               FROM event_log l
               LEFT JOIN users u ON u.id = l.user_id
               LEFT JOIN users a ON a.id = l.actor_id
               LEFT JOIN groups g ON g.id = l.group_id
               WHERE ($1::uuid IS NULL OR l.user_id = $1 OR l.actor_id = $1)
                 AND ($2::text IS NULL OR l.source = $2)
                 AND ($3::text IS NULL OR split_part(l.type, ':', 1) = $3)
                 AND ($4::text IS NULL OR l.type = $4)
                 AND ($5::text IS NULL OR l.outcome = $5)
                 AND ($6::inet IS NULL OR l.ip_address = $6)
                 AND ($7::uuid IS NULL OR l.group_id = $7)
                 AND ($8::timestamptz IS NULL OR l.created_at >= $8)
                 AND ($9::timestamptz IS NULL OR l.created_at < $9)
                 AND ($10::text IS NULL
                      OR l.type ILIKE $10 OR host(l.ip_address) ILIKE $10
                      OR l.user_agent ILIKE $10 OR l.metadata::text ILIKE $10
                      OR l.user_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.actor_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.group_id IN (SELECT id FROM groups WHERE name ILIKE $10)
                      OR $11 IN (l.id, l.user_id, l.actor_id, l.group_id))
                 AND ($12::timestamptz IS NULL OR (l.created_at, l.id) < ($12, $13::uuid))
               ORDER BY l.created_at DESC, l.id DESC
               LIMIT $14"#,
            f.user_id,
            f.source,
            f.category,
            f.event_type,
            f.outcome,
            f.ip,
            f.group_id,
            f.from,
            f.to,
            f.pattern.as_deref(),
            f.search_id,
            cursor.map(|c| c.created_at),
            cursor.map(|c| c.id),
            limit,
        )
        .fetch_all(conn)
        .await
    }

    async fn oldest_first(
        conn: &mut PgConnection,
        f: &Filters<'_>,
        cursor: Option<EventCursor>,
        limit: i64,
    ) -> sqlx::Result<Vec<EventLogEntryDto>> {
        sqlx::query_as!(
            EventLogEntryDto,
            r#"SELECT l.id AS "id!", l.source AS "source!: EventSource", l.type AS "type!",
                      l.outcome AS "outcome: Outcome",
                      l.user_id, u.email AS "user_email?", l.actor_id, a.email AS "actor_email?",
                      l.group_id, g.name AS "group_name?",
                      host(l.ip_address) AS ip_address, l.user_agent,
                      l.metadata AS "metadata!", l.created_at AS "created_at!"
               FROM event_log l
               LEFT JOIN users u ON u.id = l.user_id
               LEFT JOIN users a ON a.id = l.actor_id
               LEFT JOIN groups g ON g.id = l.group_id
               WHERE ($1::uuid IS NULL OR l.user_id = $1 OR l.actor_id = $1)
                 AND ($2::text IS NULL OR l.source = $2)
                 AND ($3::text IS NULL OR split_part(l.type, ':', 1) = $3)
                 AND ($4::text IS NULL OR l.type = $4)
                 AND ($5::text IS NULL OR l.outcome = $5)
                 AND ($6::inet IS NULL OR l.ip_address = $6)
                 AND ($7::uuid IS NULL OR l.group_id = $7)
                 AND ($8::timestamptz IS NULL OR l.created_at >= $8)
                 AND ($9::timestamptz IS NULL OR l.created_at < $9)
                 AND ($10::text IS NULL
                      OR l.type ILIKE $10 OR host(l.ip_address) ILIKE $10
                      OR l.user_agent ILIKE $10 OR l.metadata::text ILIKE $10
                      OR l.user_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.actor_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.group_id IN (SELECT id FROM groups WHERE name ILIKE $10)
                      OR $11 IN (l.id, l.user_id, l.actor_id, l.group_id))
                 AND ($12::timestamptz IS NULL OR (l.created_at, l.id) > ($12, $13::uuid))
               ORDER BY l.created_at ASC, l.id ASC
               LIMIT $14"#,
            f.user_id,
            f.source,
            f.category,
            f.event_type,
            f.outcome,
            f.ip,
            f.group_id,
            f.from,
            f.to,
            f.pattern.as_deref(),
            f.search_id,
            cursor.map(|c| c.created_at),
            cursor.map(|c| c.id),
            limit,
        )
        .fetch_all(conn)
        .await
    }

    async fn count(conn: &mut PgConnection, f: &Filters<'_>) -> sqlx::Result<i64> {
        sqlx::query_scalar!(
            r#"SELECT COUNT(*) AS "count!"
               FROM event_log l
               WHERE ($1::uuid IS NULL OR l.user_id = $1 OR l.actor_id = $1)
                 AND ($2::text IS NULL OR l.source = $2)
                 AND ($3::text IS NULL OR split_part(l.type, ':', 1) = $3)
                 AND ($4::text IS NULL OR l.type = $4)
                 AND ($5::text IS NULL OR l.outcome = $5)
                 AND ($6::inet IS NULL OR l.ip_address = $6)
                 AND ($7::uuid IS NULL OR l.group_id = $7)
                 AND ($8::timestamptz IS NULL OR l.created_at >= $8)
                 AND ($9::timestamptz IS NULL OR l.created_at < $9)
                 AND ($10::text IS NULL
                      OR l.type ILIKE $10 OR host(l.ip_address) ILIKE $10
                      OR l.user_agent ILIKE $10 OR l.metadata::text ILIKE $10
                      OR l.user_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.actor_id IN (SELECT id FROM users WHERE email ILIKE $10)
                      OR l.group_id IN (SELECT id FROM groups WHERE name ILIKE $10)
                      OR $11 IN (l.id, l.user_id, l.actor_id, l.group_id))"#,
            f.user_id,
            f.source,
            f.category,
            f.event_type,
            f.outcome,
            f.ip,
            f.group_id,
            f.from,
            f.to,
            f.pattern.as_deref(),
            f.search_id,
        )
        .fetch_one(conn)
        .await
    }
}

/// Both halves in the order asked for. Each is sorted already and at most a
/// page and one long, which is all the merged page can use of either.
fn merge(
    mut local: Vec<EventLogEntryDto>,
    remote: Vec<SecurityEventRecord>,
    order: SortOrder,
) -> Vec<EventLogEntryDto> {
    local.extend(remote.into_iter().map(EventLogEntryDto::from));
    match order {
        SortOrder::Desc => local.sort_by_key(|e| Reverse((e.created_at, e.id))),
        SortOrder::Asc => local.sort_by_key(|e| (e.created_at, e.id)),
    }
    local
}

impl From<SecurityEventRecord> for EventLogEntryDto {
    fn from(event: SecurityEventRecord) -> Self {
        Self {
            id: event.id,
            source: EventSource::Security,
            outcome: match event.outcome.as_str() {
                "success" => Some(Outcome::Success),
                "failure" => Some(Outcome::Failure),
                _ => None,
            },
            r#type: event.event_type,
            user_id: event.user_id,
            user_email: event.user_email,
            actor_id: event.actor_id,
            actor_email: event.actor_email,
            group_id: None,
            group_name: None,
            ip_address: event.ip_address,
            user_agent: event.user_agent,
            metadata: if event.metadata.is_null() {
                Value::Object(Default::default())
            } else {
                event.metadata
            },
            created_at: event.created_at,
        }
    }
}

/// The query's filters as the SQL binds them.
struct Filters<'a> {
    user_id: Option<Uuid>,
    source: Option<&'static str>,
    category: Option<&'a str>,
    event_type: Option<&'a str>,
    outcome: Option<&'static str>,
    ip: Option<IpNetwork>,
    group_id: Option<Uuid>,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
    pattern: Option<String>,
    search_id: Option<Uuid>,
}

impl<'a> From<&'a EventLogQuery> for Filters<'a> {
    fn from(query: &'a EventLogQuery) -> Self {
        let (pattern, search_id) = search_params(query.search.as_deref());

        Self {
            user_id: query.user_id,
            source: query.source.map(EventSource::as_str),
            category: query.category(),
            event_type: query.event_type(),
            outcome: query.outcome.map(Outcome::as_str),
            ip: query.ip.map(IpNetwork::from),
            group_id: query.group_id,
            from: query.from,
            to: query.to,
            pattern,
            search_id,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn local(id: u128, micros: i64) -> EventLogEntryDto {
        EventLogEntryDto::from(remote(id, micros))
    }

    fn remote(id: u128, micros: i64) -> SecurityEventRecord {
        SecurityEventRecord {
            id: Uuid::from_u128(id),
            event_type: "auth:sign_in".into(),
            outcome: "success".into(),
            user_id: None,
            user_email: None,
            actor_id: None,
            actor_email: None,
            ip_address: None,
            user_agent: None,
            metadata: Value::Null,
            created_at: DateTime::from_timestamp_micros(micros).unwrap(),
        }
    }

    fn ids(entries: &[EventLogEntryDto]) -> Vec<u128> {
        entries.iter().map(|e| e.id.as_u128()).collect()
    }

    #[test]
    fn both_halves_interleave_by_time_then_id() {
        let merged = merge(
            vec![local(1, 30), local(2, 10)],
            vec![remote(3, 20), remote(4, 30)],
            SortOrder::Desc,
        );
        assert_eq!(ids(&merged), [4, 1, 3, 2]);

        let merged = merge(
            vec![local(2, 10), local(1, 30)],
            vec![remote(3, 20), remote(4, 30)],
            SortOrder::Asc,
        );
        assert_eq!(ids(&merged), [2, 3, 1, 4]);
    }

    #[test]
    fn events_of_the_authorization_server_read_as_security_events() {
        let entry = local(1, 10);
        assert_eq!(entry.source, EventSource::Security);
        assert_eq!(entry.outcome, Some(Outcome::Success));
        assert!(entry.metadata.is_object());
    }
}
