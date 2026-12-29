-- Members can change the address of their account: an account action of its
-- own, confirmed with a code mailed to the new address
-- (server/src/auth/email_change.rs).
ALTER TABLE public.account_actions
    DROP CONSTRAINT account_actions_action_check,
    ADD CONSTRAINT account_actions_action_check CHECK (action IN (
        'confirm', 'password', 'two-factor', 'recovery-codes', 'passkey', 'google', 'apple',
        'email'
    ));

-- A password reset token names an address, so one issued before a change must
-- stay dead even when the account later gets that address back.
ALTER TABLE public.accounts
    ADD COLUMN email_changed_at timestamp with time zone;

-- The codes mailed to a new address. A row also stands for an address that
-- already has an account and got no code, so both count and behave alike.
CREATE TABLE public.email_changes (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    -- The session the code was asked for in: only it can redeem the code.
    family_id uuid NOT NULL,
    email text NOT NULL,
    code text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used boolean DEFAULT false NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_email_changes_user_created_at
    ON public.email_changes (user_id, created_at DESC);
CREATE INDEX idx_email_changes_email_created_at
    ON public.email_changes (email, created_at DESC);
CREATE INDEX idx_email_changes_created_at ON public.email_changes (created_at);

-- The API keeps a copy of the address. The event names the account only; the
-- API asks for the address it has now.
CREATE FUNCTION public.announce_email_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM record_event(jsonb_build_object(
        'type', 'emailChanged',
        'userId', NEW.id
    ));
    RETURN NULL;
END;
$$;

CREATE TRIGGER accounts_email_changed
    AFTER UPDATE OF email ON public.accounts
    FOR EACH ROW
    WHEN (OLD.email IS DISTINCT FROM NEW.email)
    EXECUTE FUNCTION public.announce_email_change();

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

    -- Kept a day like password resets, so the send limits can count them.
    DELETE FROM email_changes WHERE created_at < now() - interval '1 day';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM mfa_pending_secrets WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_challenges WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_registrations WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM verifications WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM agent_grants g
    WHERE g.granted_at < now() - interval '1 day'
      AND NOT EXISTS (
          SELECT 1 FROM refresh_tokens t
          WHERE t.user_id = g.user_id AND t.client_id = g.client_id
            AND t.revoked_at IS NULL AND t.expires_at > now()
      );
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM agent_clients c
    WHERE c.created_at < now() - interval '1 day'
      AND NOT EXISTS (SELECT 1 FROM agent_grants g WHERE g.client_id = c.id);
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
                 + (SELECT count(*) FROM email_changes
                    WHERE created_at < cutoff.at - interval '1 day')
                 + (SELECT count(*) FROM mfa_pending_secrets WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM passkey_challenges WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM passkey_registrations WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM verifications WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM agent_clients c
                    WHERE c.created_at < cutoff.at - interval '1 day'
                      AND NOT EXISTS (SELECT 1 FROM agent_grants g WHERE g.client_id = c.id))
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
        )),
        (4, 'auth-event-outbox', (
            SELECT count(*) FROM event_outbox WHERE created_at < now() - interval '5 minutes'
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;
