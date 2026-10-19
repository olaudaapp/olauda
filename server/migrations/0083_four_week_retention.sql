-- Activity and spent group invites are kept for 28 days instead of 30:
-- exactly four weeks, so the activity charts cover every weekday equally.
-- The pg_cron jobs call these functions by name and need no change.

CREATE OR REPLACE FUNCTION public.cleanup_old_user_activity()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM user_activity WHERE created_at < now() - interval '28 days';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_expired_group_invites()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM group_invites
    WHERE expires_at < now() - interval '28 days'
       OR used_at < now() - interval '28 days'
       OR revoked_at < now() - interval '28 days';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_job_backlog()
    RETURNS TABLE (job text, overdue bigint)
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    WITH cutoff AS (SELECT now() - interval '12 hours' AS at)
    SELECT backlog.job, backlog.overdue
    FROM cutoff, LATERAL (VALUES
        (1, 'cleanup-refresh-tokens', (
            SELECT count(*) FROM refresh_tokens
            WHERE expires_at < cutoff.at OR revoked_at < cutoff.at - interval '7 days'
        )),
        (2, 'cleanup-mfa-pending', (
            SELECT count(*) FROM mfa_pending_secrets WHERE expires_at < cutoff.at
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
        (6, 'cleanup-unverified-users', (
            SELECT count(*) FROM verifications WHERE expires_at < cutoff.at
        )),
        (7, 'cleanup-password-resets', (
            SELECT count(*) FROM password_resets WHERE created_at < cutoff.at - interval '1 day'
        )),
        (8, 'cleanup-old-items', (
            SELECT count(*) FROM items WHERE due_date < cutoff.at - interval '90 days'
        )),
        (9, 'cleanup-old-schedule-subs', (
            SELECT count(*) FROM schedule_subs sub
            JOIN schedules lesson ON lesson.id = sub.lesson_id
            WHERE schedule_sub_date(sub.week_start, sub.day, lesson.day)
                  < (cutoff.at - interval '90 days')::date
        )),
        (10, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (11, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;
