-- The days a member caught up on with the recap. They missed them, so nothing
-- asks them whether the lessons of these days gave homework.
CREATE TABLE public.recap_days (
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    day date NOT NULL,
    PRIMARY KEY (tenant_id, user_id, day)
);

CREATE INDEX idx_recap_days_user ON public.recap_days (user_id);

-- A lesson is asked about for two weeks at most. When someone was away is
-- nobody's business for longer than that, so the days go as soon as they can.
CREATE FUNCTION public.cleanup_recap_days()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM recap_days WHERE day < current_date - 15;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- Same function as in 0127, with the new job added.
CREATE OR REPLACE FUNCTION public.background_job_backlog()
    RETURNS TABLE (job text, overdue bigint)
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    WITH cutoff AS (SELECT now() - interval '12 hours' AS at)
    SELECT backlog.job, backlog.overdue
    FROM cutoff, LATERAL (VALUES
        (1, 'cleanup-web-sessions', (
            SELECT count(*) FROM web_sessions WHERE expires_at < cutoff.at
        )),
        (2, 'cleanup-deleted-accounts', (
            SELECT count(*) FROM deleted_accounts WHERE deleted_at < cutoff.at - interval '1 hour'
        )),
        (3, 'cleanup-group-invites', (
            SELECT count(*) FROM group_invites
            WHERE expires_at < cutoff.at - interval '28 days'
               OR used_at < cutoff.at - interval '28 days'
               OR revoked_at < cutoff.at - interval '28 days'
        )),
        (4, 'cleanup-share-links', (
            SELECT (SELECT count(*) FROM share_links WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM join_requests WHERE expires_at < cutoff.at)
        )),
        (5, 'cleanup-user-activity', (
            SELECT count(*) FROM user_activity WHERE created_at < cutoff.at - interval '28 days'
        )),
        (6, 'cleanup-security-events', (
            SELECT count(*) FROM security_events
            WHERE created_at < cutoff.at - security_events_retention()
        )),
        (7, 'cleanup-old-items', (
            SELECT count(*) FROM items WHERE due_date < cutoff.at - interval '90 days'
        )),
        (8, 'cleanup-old-schedule-subs', (
            SELECT count(*) FROM schedule_subs sub
            JOIN schedules lesson ON lesson.id = sub.lesson_id
            WHERE schedule_sub_date(sub.week_start, sub.day, lesson.day)
                  < (cutoff.at - interval '90 days')::date
        )),
        (9, 'cleanup-old-homework-lessons', (
            SELECT count(*) FROM homework_lessons
            WHERE lesson_date < (cutoff.at - interval '365 days')::date
        )),
        (10, 'cleanup-recap-days', (
            SELECT count(*) FROM recap_days WHERE day < (cutoff.at - interval '15 days')::date
        )),
        (11, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (12, 'cleanup-decided-reports', (
            SELECT count(*) FROM reports WHERE decided_at < cutoff.at - interval '90 days'
        )),
        (13, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (14, 'database-backup', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'database-backup' AND succeeded_at > now() - interval '25 hours'
                ) THEN 0
                ELSE 1
            END
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;

DO $migration$
BEGIN
    IF current_setting('shared_preload_libraries') NOT LIKE '%pg_cron%'
       OR current_setting('cron.database_name', true) IS DISTINCT FROM current_database()
    THEN
        RAISE NOTICE 'pg_cron is not loaded for this database, so no cleanup job is scheduled.';
        RETURN;
    END IF;

    PERFORM cron.schedule('cleanup-recap-days', '15 */6 * * *',
        $job$SELECT public.cleanup_recap_days()$job$);
END
$migration$;
