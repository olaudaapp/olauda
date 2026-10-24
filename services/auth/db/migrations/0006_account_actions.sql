-- A security action the app hands over to this server, so that whatever the
-- user enters for it (a password, a code, a passkey, Google) reaches only
-- this server: confirming who they are, a password, two-factor
-- authentication, recovery codes, a passkey or a Google link. The API asks
-- for it on the user's behalf and gets a link with a ticket; the browser that
-- opens the link redeems the ticket once and continues with the
-- `__Host-account_action` cookie. Both are stored hashed.
CREATE TABLE public.account_actions (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    -- Cleared when the ticket is redeemed, so a link works only once.
    ticket_hash text UNIQUE,
    ticket_expires_at timestamp with time zone NOT NULL,
    cookie_hash text UNIQUE,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    -- The session (refresh token family) the action is taken in; confirming
    -- who the user is renews its `authenticated_at`.
    family_id uuid NOT NULL,
    action text NOT NULL CHECK (action IN (
        'confirm', 'password', 'two-factor', 'recovery-codes', 'passkey', 'google'
    )),
    -- Where the result goes: the app window that opened this one (`opener`),
    -- or a link on the app's origin.
    return_to jsonb NOT NULL,
    -- Set while a confirmation with Google waits for the account's second
    -- factor.
    second_factor_due_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE INDEX idx_account_actions_expires_at ON public.account_actions (expires_at);

-- A confirmation with Google waits for the second factor on its action now.
DROP TABLE public.reauth_pending;

-- How the account signs in changed, whichever path changed it: a password, a
-- passkey, a Google link, two-factor authentication, its recovery codes. The
-- announcement goes the way of the session changes
-- (0003_session_notices.sql), so the API updates every open screen of the
-- account. No session is named, so none ends.
CREATE FUNCTION public.announce_sign_in_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM pg_notify('session_changes', json_build_object(
        'userId', CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END,
        'sessionId', NULL,
        'ended', false
    )::text);
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.announce_account_sign_in_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM pg_notify('session_changes', json_build_object(
        'userId', NEW.id,
        'sessionId', NULL,
        'ended', false
    )::text);
    RETURN NULL;
END;
$$;

CREATE TRIGGER accounts_sign_in_changed
    AFTER UPDATE OF password_hash, mfa_enabled ON public.accounts
    FOR EACH ROW
    WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash
          OR OLD.mfa_enabled IS DISTINCT FROM NEW.mfa_enabled)
    EXECUTE FUNCTION public.announce_account_sign_in_change();

CREATE TRIGGER passkeys_sign_in_changed
    AFTER INSERT OR DELETE OR UPDATE OF name ON public.passkeys
    FOR EACH ROW
    EXECUTE FUNCTION public.announce_sign_in_change();

CREATE TRIGGER oauth_accounts_sign_in_changed
    AFTER INSERT OR DELETE ON public.oauth_accounts
    FOR EACH ROW
    EXECUTE FUNCTION public.announce_sign_in_change();

-- Identical payloads within a transaction arrive once, so replacing all
-- recovery codes announces it once.
CREATE TRIGGER mfa_recovery_codes_changed
    AFTER INSERT OR DELETE OR UPDATE OF used_at ON public.mfa_recovery_codes
    FOR EACH ROW
    EXECUTE FUNCTION public.announce_sign_in_change();

CREATE OR REPLACE FUNCTION public.cleanup_expired_auth_state()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted integer := 0;
    count integer;
BEGIN
    DELETE FROM refresh_tokens
    WHERE expires_at < now() OR revoked_at < now() - interval '7 days';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM browser_sessions WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM authorization_requests WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    -- Redeemed codes are kept a little longer, so a replay is still
    -- recognized as one.
    DELETE FROM authorization_codes WHERE expires_at < now() - interval '1 hour';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM client_assertions WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM account_actions WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM password_resets WHERE created_at < now() - interval '1 day';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM mfa_pending_secrets WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_challenges WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_registrations WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM verifications WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    RETURN deleted;
END;
$$;

CREATE OR REPLACE FUNCTION public.job_backlog()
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
                 + (SELECT count(*) FROM account_actions WHERE expires_at < cutoff.at)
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
