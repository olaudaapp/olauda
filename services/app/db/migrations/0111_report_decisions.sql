-- Reports get decided instead of deleted: a report stays open until a
-- superadmin upholds it (by deleting the content or banning its author) or
-- dismisses it. A decision covers the content, so every open report about the
-- same task, note or file is decided with it.
--
-- Automatic reports kept their score in an English sentence; it becomes a
-- number the app words in the reader's language.

ALTER TABLE public.reports
    ADD COLUMN status text NOT NULL DEFAULT 'open'
        CONSTRAINT reports_status_check CHECK (status IN ('open', 'upheld', 'dismissed')),
    ADD COLUMN decided_at timestamp with time zone,
    ADD COLUMN decided_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
    -- Who made the reported content: the creator of the task or note, or the
    -- uploader of the file. Kept apart from the snapshot, so a ban reaches the
    -- account even after the content is gone.
    ADD COLUMN author_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
    -- How likely automatic screening found the file to break the policy, 0–1.
    ADD COLUMN screening_score real
        CONSTRAINT reports_screening_score_check CHECK (screening_score BETWEEN 0 AND 1),
    ADD CONSTRAINT reports_decision_check CHECK ((status = 'open') = (decided_at IS NULL));

UPDATE public.reports r
SET author_id = COALESCE(
    CASE r.report_type
        WHEN 'task' THEN (SELECT created_by FROM public.items WHERE id = (r.details ->> 'itemId')::uuid)
        WHEN 'note' THEN (SELECT created_by FROM public.notes WHERE id = (r.details ->> 'itemId')::uuid)
        WHEN 'media' THEN (SELECT uploaded_by FROM public.assets WHERE id = (r.details ->> 'itemId')::uuid)
    END,
    (SELECT id FROM public.users WHERE email = r.details ->> 'creatorEmail')
);

UPDATE public.reports
SET screening_score = substring(reason FROM '\((\d+)% policy risk\)')::real / 100,
    reason = NULL
WHERE automatic;

DROP INDEX IF EXISTS public.idx_reports_details;
CREATE INDEX idx_reports_open_content ON public.reports (report_type, (details ->> 'itemId'))
    WHERE status = 'open';
CREATE INDEX idx_reports_status_reported_at ON public.reports (status, automatic, reported_at DESC);
CREATE INDEX idx_reports_author_id ON public.reports (author_id);
CREATE INDEX idx_reports_decided_by ON public.reports (decided_by);

-- Decided reports are kept for three months, so superadmins can look back on
-- what was decided, and then deleted with the reporter's address in them.
CREATE FUNCTION public.cleanup_decided_reports()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM reports WHERE decided_at < now() - interval '90 days';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- Same function as in 0103, with the new job added.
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
        (4, 'cleanup-user-activity', (
            SELECT count(*) FROM user_activity WHERE created_at < cutoff.at - interval '28 days'
        )),
        (5, 'cleanup-security-events', (
            SELECT count(*) FROM security_events
            WHERE created_at < cutoff.at - security_events_retention()
        )),
        (6, 'cleanup-old-items', (
            SELECT count(*) FROM items WHERE due_date < cutoff.at - interval '90 days'
        )),
        (7, 'cleanup-old-schedule-subs', (
            SELECT count(*) FROM schedule_subs sub
            JOIN schedules lesson ON lesson.id = sub.lesson_id
            WHERE schedule_sub_date(sub.week_start, sub.day, lesson.day)
                  < (cutoff.at - interval '90 days')::date
        )),
        (8, 'cleanup-old-homework-lessons', (
            SELECT count(*) FROM homework_lessons
            WHERE lesson_date < (cutoff.at - interval '365 days')::date
        )),
        (9, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (10, 'cleanup-decided-reports', (
            SELECT count(*) FROM reports WHERE decided_at < cutoff.at - interval '90 days'
        )),
        (11, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (12, 'database-backup', (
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

    PERFORM cron.schedule('cleanup-decided-reports', '30 */6 * * *',
        $job$SELECT public.cleanup_decided_reports()$job$);
END
$migration$;
