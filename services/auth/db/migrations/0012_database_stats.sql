-- The superadmins' database page: the slowest queries come from
-- pg_stat_statements, the growth of the tables from a daily record of their
-- sizes, and the backups from what the backup stored (backup/backup.sh).

-- The views only answer while the image loads the library at start
-- (Dockerfile); the authorization server checks that before it reads them, so the extension
-- can exist ahead of a database started without it.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

CREATE TABLE database_backups (
    name text PRIMARY KEY,
    size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
    completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_database_backups_completed_at ON database_backups (completed_at DESC);

-- One row per table and day; the page compares today with a week ago.
CREATE TABLE table_sizes (
    day date NOT NULL,
    table_name text NOT NULL,
    total_bytes bigint NOT NULL CHECK (total_bytes >= 0),
    PRIMARY KEY (day, table_name)
);

CREATE OR REPLACE FUNCTION public.record_table_sizes()
    RETURNS void
    LANGUAGE sql
    SET search_path TO 'public'
AS $$
    INSERT INTO table_sizes (day, table_name, total_bytes)
    SELECT current_date, c.relname, pg_total_relation_size(c.oid)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ON CONFLICT (day, table_name) DO UPDATE SET total_bytes = EXCLUDED.total_bytes;

    DELETE FROM table_sizes WHERE day < current_date - 28;
$$;

-- Each table's size a week ago, or the last recorded before that.
CREATE OR REPLACE FUNCTION public.week_old_table_sizes()
    RETURNS TABLE (table_name text, total_bytes bigint)
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT DISTINCT ON (table_name) table_name, total_bytes
    FROM table_sizes
    WHERE day <= current_date - 7
    ORDER BY table_name, day DESC
$$;

-- Today's sizes right away, so the first comparison needs only a week.
SELECT public.record_table_sizes();

DO $migration$
BEGIN
    IF current_setting('shared_preload_libraries') NOT LIKE '%pg_cron%'
       OR current_setting('cron.database_name', true) IS DISTINCT FROM current_database()
    THEN
        RAISE NOTICE 'pg_cron is not loaded for this database, so table sizes are not recorded.';
        RETURN;
    END IF;

    PERFORM cron.schedule('record-table-sizes', '50 2 * * *',
        $job$SELECT public.record_table_sizes()$job$);
END
$migration$;
