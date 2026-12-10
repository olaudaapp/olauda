//! A database as the superadmins' database page shows it: size and growth,
//! connections, the slowest queries and the backups. The API reads its own;
//! the authorization server has a copy for its database and sends what it
//! reads through the service API.

use super::dto::DatabasesDto;
use crate::state::AppState;
use crate::{
    error::AppResult,
    identity::service_api::{
        ConnectionPoolDto, DatabaseBackupDto, DatabaseStatsDto, SlowQueryDto, TableStatsDto,
    },
};
use reqwest::Method;
use sqlx::{PgConnection, PgPool};

/// The tables the page lists.
const TOP_TABLES: i64 = 15;
/// The queries the page lists.
const TOP_QUERIES: i64 = 10;
/// Queries run fewer times than this say little about their speed.
const MIN_CALLS: i64 = 5;
/// The backups the page lists: a week of daily ones.
const RECENT_BACKUPS: i64 = 7;

/// The API's database and the authorization server's, read at once.
pub async fn read_databases(state: &AppState) -> AppResult<DatabasesDto> {
    let reader = DatabaseReader::new(&state.db);
    let (app, auth) = tokio::join!(
        reader.read(),
        state
            .auth_server
            .call::<(), DatabaseStatsDto>(Method::GET, "/database", None, None),
    );
    Ok(DatabasesDto {
        app: app?,
        auth: auth?,
    })
}

pub struct DatabaseReader {
    db: PgPool,
}

impl DatabaseReader {
    pub fn new(db: &PgPool) -> Self {
        Self { db: db.clone() }
    }

    pub async fn read(&self) -> AppResult<DatabaseStatsDto> {
        let mut conn = self.db.acquire().await?;
        let overview = sqlx::query!(
            r#"
            SELECT
                pg_database_size(current_database()) AS "size_bytes!",
                (SELECT count(*) FROM pg_stat_activity
                 WHERE backend_type = 'client backend') AS "connections!",
                current_setting('max_connections')::bigint AS "max_connections!",
                (SELECT blks_hit::float8 / nullif(blks_hit + blks_read, 0)
                 FROM pg_stat_database WHERE datname = current_database()) AS cache_hit_ratio,
                -- The extension's views fail unless the library was loaded at start.
                current_setting('shared_preload_libraries') LIKE '%pg_stat_statements%'
                    AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements')
                    AS "statements_loaded!",
                (SELECT sum(pg_total_relation_size(c.oid) - w.total_bytes)::bigint
                 FROM week_old_table_sizes() w
                 JOIN pg_class c ON c.relname = w.table_name
                  AND c.relnamespace = 'public'::regnamespace
                  AND c.relkind IN ('r', 'p')) AS growth_bytes
            "#
        )
        .fetch_one(&mut *conn)
        .await?;

        let tables = tables(&mut conn).await?;
        let slow_queries = if overview.statements_loaded {
            Some(slow_queries(&mut conn).await?)
        } else {
            None
        };
        let backups = sqlx::query_as!(
            DatabaseBackupDto,
            "SELECT name, size_bytes, completed_at FROM database_backups
             ORDER BY completed_at DESC LIMIT $1",
            RECENT_BACKUPS,
        )
        .fetch_all(&mut *conn)
        .await?;

        Ok(DatabaseStatsDto {
            size_bytes: overview.size_bytes,
            growth_bytes: overview.growth_bytes,
            connections: overview.connections,
            max_connections: overview.max_connections,
            pool: ConnectionPoolDto {
                size: self.db.size(),
                idle: u32::try_from(self.db.num_idle()).unwrap_or(u32::MAX),
                max: self.db.options().get_max_connections(),
            },
            cache_hit_ratio: overview.cache_hit_ratio,
            tables,
            slow_queries,
            backups,
        })
    }
}

async fn tables(conn: &mut PgConnection) -> AppResult<Vec<TableStatsDto>> {
    Ok(sqlx::query_as!(
        TableStatsDto,
        r#"
        SELECT
            c.relname::text AS "name!",
            pg_total_relation_size(c.oid) AS "total_bytes!",
            pg_table_size(c.oid) AS "table_bytes!",
            pg_indexes_size(c.oid) AS "index_bytes!",
            coalesce(s.n_live_tup, 0) AS "live_rows!",
            coalesce(s.n_dead_tup, 0) AS "dead_rows!",
            pg_total_relation_size(c.oid) - w.total_bytes AS growth_bytes,
            greatest(s.last_vacuum, s.last_autovacuum) AS last_vacuum_at
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        LEFT JOIN week_old_table_sizes() w ON w.table_name = c.relname
        WHERE c.relkind IN ('r', 'p')
        ORDER BY pg_total_relation_size(c.oid) DESC
        LIMIT $1
        "#,
        TOP_TABLES,
    )
    .fetch_all(conn)
    .await?)
}

async fn slow_queries(conn: &mut PgConnection) -> AppResult<Vec<SlowQueryDto>> {
    Ok(sqlx::query_as!(
        SlowQueryDto,
        r#"
        SELECT
            left(regexp_replace(query, '\s+', ' ', 'g'), 2000) AS "query!",
            calls AS "calls!",
            mean_exec_time AS "mean_ms!",
            total_exec_time AS "total_ms!",
            rows AS "rows!"
        FROM pg_stat_statements
        WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
          AND toplevel
          AND calls >= $1
          -- Transaction control and settings are fast; only their count is high.
          AND query !~* '^\s*(begin|commit|rollback|savepoint|release|set|show|reset|discard|deallocate)\M'
        ORDER BY mean_exec_time DESC
        LIMIT $2
        "#,
        MIN_CALLS,
        TOP_QUERIES,
    )
    .fetch_all(conn)
    .await?)
}
