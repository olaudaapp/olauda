-- How far the scheduled jobs are behind, judged by the rows they should have
-- removed already. The API shows it in the superadmins' overview, next to its
-- own jobs (server/src/super_admin/service.rs). The database backup
-- (database/backup) records a heartbeat here like the API's.
CREATE FUNCTION public.job_backlog()
    RETURNS TABLE (job text, overdue bigint)
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    WITH cutoff AS (SELECT now() - interval '12 hours' AS at)
    SELECT backlog.job, backlog.overdue
    FROM cutoff, LATERAL (VALUES
        (1, 'cleanup-auth-state', (
            SELECT (SELECT count(*) FROM refresh_tokens
                    WHERE expires_at < cutoff.at OR revoked_at < cutoff.at - interval '7 days')
                 + (SELECT count(*) FROM browser_sessions WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM authorization_requests WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM authorization_codes
                    WHERE expires_at < cutoff.at - interval '1 hour')
                 + (SELECT count(*) FROM client_assertions WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM reauth_pending WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM password_resets
                    WHERE created_at < cutoff.at - interval '1 day')
                 + (SELECT count(*) FROM mfa_pending_secrets WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM passkey_challenges WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM passkey_registrations WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM verifications WHERE expires_at < cutoff.at)
        )),
        (2, 'cleanup-auth-security-events', (
            SELECT count(*) FROM security_events
            WHERE created_at < cutoff.at - security_events_retention()
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (3, 'auth-database-backup', (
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
