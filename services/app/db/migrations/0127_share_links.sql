-- Links that show one task or note to people outside its group, and the
-- requests of those people to join. Both expire after a week. Neither token
-- is ever shown again, so only its SHA-256 digest is kept and a copy of the
-- database holds no working link.

CREATE TABLE public.share_links (
    token_hash text PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    item_id    uuid REFERENCES public.items (id) ON DELETE CASCADE,
    note_id    uuid REFERENCES public.notes (id) ON DELETE CASCADE,
    -- A link opens only while this member may share, so it goes with their
    -- account.
    created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT share_links_content_check CHECK (num_nonnulls(item_id, note_id) = 1)
);

CREATE INDEX share_links_tenant_id_idx ON public.share_links (tenant_id);
CREATE INDEX share_links_item_id_idx ON public.share_links (item_id);
CREATE INDEX share_links_note_id_idx ON public.share_links (note_id);
CREATE INDEX share_links_created_by_idx ON public.share_links (created_by);

CREATE TABLE public.join_requests (
    token_hash  text PRIMARY KEY,
    -- The half of the request that stays on the device it was made on. Only
    -- who holds it, or is signed in to the account it was made with, may join
    -- once a member allowed it.
    secret_hash text NOT NULL,
    user_id     uuid REFERENCES public.users (id) ON DELETE CASCADE,
    tenant_id   uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    -- What the person was looking at, which opens once they joined.
    item_id     uuid REFERENCES public.items (id) ON DELETE SET NULL,
    note_id     uuid REFERENCES public.notes (id) ON DELETE SET NULL,
    language    text NOT NULL,
    -- The invite a member allowed the request with.
    invite_id   uuid UNIQUE REFERENCES public.group_invites (id) ON DELETE CASCADE,
    created_at  timestamp with time zone NOT NULL DEFAULT now(),
    expires_at  timestamp with time zone NOT NULL
);

CREATE INDEX join_requests_tenant_id_idx ON public.join_requests (tenant_id);
CREATE INDEX join_requests_user_id_idx ON public.join_requests (user_id);
CREATE INDEX join_requests_item_id_idx ON public.join_requests (item_id);
CREATE INDEX join_requests_note_id_idx ON public.join_requests (note_id);

CREATE FUNCTION public.cleanup_expired_share_links()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    links integer;
    requests integer;
BEGIN
    DELETE FROM share_links WHERE expires_at < now();
    GET DIAGNOSTICS links = ROW_COUNT;
    DELETE FROM join_requests WHERE expires_at < now();
    GET DIAGNOSTICS requests = ROW_COUNT;
    RETURN links + requests;
END;
$$;

-- Same function as in 0111, with the new job added.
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
        (10, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (11, 'cleanup-decided-reports', (
            SELECT count(*) FROM reports WHERE decided_at < cutoff.at - interval '90 days'
        )),
        (12, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (13, 'database-backup', (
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

    PERFORM cron.schedule('cleanup-share-links', '35 */6 * * *',
        $job$SELECT public.cleanup_expired_share_links()$job$);
END
$migration$;
