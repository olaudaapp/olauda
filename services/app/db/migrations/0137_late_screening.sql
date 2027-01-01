-- A file whose screening failed, as while Google Gemini is down, is stored and
-- shown all the same. It is screened again until an answer comes: this is when
-- next, and how often that was tried. NULL for every other file.
ALTER TABLE public.assets
    ADD COLUMN screening_due_at timestamptz,
    ADD COLUMN screening_attempts smallint NOT NULL DEFAULT 0;

CREATE INDEX assets_screening_due_idx ON public.assets (screening_due_at)
    WHERE screening_due_at IS NOT NULL;

-- The files that wait for it where others can see them. One that is still in
-- a form, or only kept for a report, does not matter yet or any more.
CREATE FUNCTION public.unscreened_files()
    RETURNS SETOF public.assets
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT a.*
    FROM assets a
    WHERE a.screening_due_at IS NOT NULL
      AND (EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
           OR EXISTS (SELECT 1 FROM note_attachments WHERE asset_id = a.id)
           OR EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
           OR EXISTS (SELECT 1 FROM users WHERE avatar_id = a.id))
$$;

-- Files that wait longer than an outage lasts show up in the overview.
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
            SELECT count(*) FROM items item
            JOIN groups g ON g.id = item.tenant_id
            WHERE item.due_date
                  < cutoff.at - make_interval(days => kept_days_of(g.group_type, g.kept_days))
        )),
        (8, 'cleanup-old-schedule-subs', (
            SELECT count(*) FROM schedule_subs sub
            JOIN lessons lesson ON lesson.id = sub.lesson_id
            JOIN groups g ON g.id = sub.tenant_id
            WHERE schedule_sub_date(sub.week_start, sub.day, lesson.day)
                  < cutoff.at::date - kept_days_of(g.group_type, g.kept_days)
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
        )),
        -- Screening a file later helps only if it is soon: others see it.
        (15, 'late-screening', (
            SELECT count(*) FROM unscreened_files()
            WHERE claimed_at < now() - interval '1 hour'
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;
