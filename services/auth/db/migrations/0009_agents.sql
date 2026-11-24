-- AI assistants (MCP clients such as Claude) a user connects to their
-- account. Unlike the two first-party clients they register themselves
-- (Dynamic Client Registration, RFC 7591), are public clients bound by PKCE,
-- and get tokens for the API's MCP endpoint only after the user agreed to
-- what they may do (`agent_grants`). Their sessions are refresh token
-- families like any other, so ending one is announced by the same triggers.

CREATE TABLE public.agent_clients (
    -- `agent-` and 32 hex digits, so it can never collide with a first-party id.
    id text PRIMARY KEY CHECK (id LIKE 'agent-%'),
    -- Chosen by whoever registered the client; shown with the host of its
    -- redirect URI, which cannot be made up.
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 64),
    redirect_uris text[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 5),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_agent_clients_created_at ON public.agent_clients (created_at);

-- What the user agreed an assistant may do. Reading the user's groups is what
-- connecting means; changing things in them needs the user's extra consent.
CREATE TABLE public.agent_grants (
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    client_id text NOT NULL REFERENCES public.agent_clients (id) ON DELETE CASCADE,
    may_write boolean NOT NULL,
    granted_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (user_id, client_id)
);

CREATE INDEX idx_agent_grants_client_id ON public.agent_grants (client_id);

ALTER TABLE public.refresh_tokens DROP CONSTRAINT refresh_tokens_revoked_reason_check;
ALTER TABLE public.refresh_tokens ADD CONSTRAINT refresh_tokens_revoked_reason_check
    CHECK (revoked_reason IN (
        'logout', 'logout_all', 'reuse_detected', 'password_change', 'admin_revoke',
        'account_deleted', 'mfa_change', 'session_limit', 'session_revoked', 'code_reuse',
        'agent_disconnected'
    ));

-- A grant lasts as long as a session of its assistant does; one left without
-- any (signed out everywhere, expired) is asked for again on the next
-- connection. A registration nobody connected within a day was abandoned.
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
