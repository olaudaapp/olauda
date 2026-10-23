-- Sign-in moved to the authorization server (server/auth), which keeps
-- identities and credentials in its own database. The API keeps the users
-- under the same id, with the email as a copy of what the authorization
-- server vouches for in the access token.
--
-- What the authorization server needs from here is set aside in the schema
-- `legacy_auth` rather than dropped. `server migrate-accounts` copies it over
-- once; a later migration drops the schema. Sessions are not copied, so
-- everyone signs in once more, and neither are passkeys: they were bound to
-- the app's domain and are registered again for olauda.com.

CREATE SCHEMA legacy_auth;

CREATE TABLE legacy_auth.accounts AS
SELECT u.id, u.email, u.password_hash,
       CASE WHEN u.mfa_enabled THEN u.mfa_secret END AS mfa_secret,
       u.mfa_last_used_step,
       COALESCE(u.preferences->>'language', 'de') AS language,
       EXISTS (SELECT 1 FROM public.banned_users b WHERE b.user_id = u.id) AS suspended,
       u.last_login_at, u.created_at
FROM public.users u;

ALTER TABLE legacy_auth.accounts ADD PRIMARY KEY (id);

CREATE TABLE legacy_auth.google_links AS
SELECT user_id, provider_user_id, provider_email, linked_at
FROM public.oauth_accounts
WHERE provider = 'google';

CREATE TABLE legacy_auth.recovery_codes AS
SELECT r.user_id, r.code_hash, r.created_at, r.used_at
FROM public.mfa_recovery_codes r
JOIN public.users u ON u.id = r.user_id
WHERE u.mfa_enabled;

DROP TABLE public.oauth_accounts,
           public.mfa_recovery_codes,
           public.mfa_pending_secrets,
           public.passkeys,
           public.passkey_challenges,
           public.passkey_registrations,
           public.password_resets,
           public.verifications,
           public.refresh_tokens;

ALTER TABLE public.users
    DROP COLUMN password_hash,
    DROP COLUMN mfa_enabled,
    DROP COLUMN mfa_secret,
    DROP COLUMN mfa_failed_attempts,
    DROP COLUMN mfa_locked_until,
    DROP COLUMN mfa_last_used_step,
    DROP COLUMN reauth_failed_attempts,
    DROP COLUMN reauth_locked_until,
    DROP COLUMN password_failed_attempts,
    DROP COLUMN password_locked_until;

-- The id comes from the authorization server, which creates the account.
ALTER TABLE public.users ALTER COLUMN id DROP DEFAULT;

COMMENT ON COLUMN public.users.email IS 'A copy of the address the authorization server vouches for; it owns the account.';
COMMENT ON COLUMN public.users.last_login_at IS 'The latest sign-in an access token of the user reported (its auth_time).';

-- The web app's sessions. The browser holds only the cookie; the tokens stay
-- here, the refresh token sealed with the server's key.
CREATE TABLE public.web_sessions (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    token_hash text NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    -- The authorization server's session (the tokens' `sid`).
    family_id uuid NOT NULL,
    access_token text NOT NULL,
    access_expires_at timestamp with time zone NOT NULL,
    refresh_token text NOT NULL,
    -- Names the session to the authorization server at sign-out.
    id_token text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE INDEX idx_web_sessions_user_id ON public.web_sessions (user_id);
CREATE INDEX idx_web_sessions_family_id ON public.web_sessions (family_id);
CREATE INDEX idx_web_sessions_expires_at ON public.web_sessions (expires_at);

-- Accounts deleted within the last hour. An access token issued before the
-- deletion stays valid until it expires and must not bring the user back as
-- a new one.
CREATE TABLE public.deleted_accounts (
    user_id uuid PRIMARY KEY,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL
);

DROP FUNCTION IF EXISTS public.cleanup_expired_refresh_tokens();
DROP FUNCTION IF EXISTS public.cleanup_expired_password_resets();
DROP FUNCTION IF EXISTS public.cleanup_expired_mfa_pending();
DROP FUNCTION IF EXISTS public.cleanup_unverified_users();

CREATE FUNCTION public.cleanup_expired_web_sessions()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM web_sessions WHERE expires_at < now();
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

CREATE FUNCTION public.cleanup_deleted_accounts()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM deleted_accounts WHERE deleted_at < now() - interval '1 hour';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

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
        (8, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (9, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (10, 'database-backup', (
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
        RAISE NOTICE 'pg_cron is not loaded for this database, so no cleanup jobs are changed.';
        RETURN;
    END IF;

    PERFORM cron.unschedule(jobname) FROM cron.job
    WHERE jobname IN ('cleanup-refresh-tokens', 'cleanup-password-resets',
                      'cleanup-mfa-pending', 'cleanup-unverified-users');

    PERFORM cron.schedule('cleanup-web-sessions', '0 */6 * * *',
        $job$SELECT public.cleanup_expired_web_sessions()$job$);
    PERFORM cron.schedule('cleanup-deleted-accounts', '10 */6 * * *',
        $job$SELECT public.cleanup_deleted_accounts()$job$);
END
$migration$;
