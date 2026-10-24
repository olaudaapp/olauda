-- Events for other services (the API, and any that follow) leave through a
-- transactional outbox: whatever changes a session or how an account signs
-- in records its event in the same transaction, so an event exists exactly
-- when its change committed. src/events/relay.rs passes the events on to the
-- event broker (the Redis stream `auth:events`) and deletes them once the
-- broker holds them. The payload is an `AuthChange` (src/events.rs), the
-- contract described in asyncapi.json.
CREATE TABLE public.event_outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- The event's identity for consumers, which may see an event twice.
    event_id uuid DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    transaction_id xid8 DEFAULT pg_current_xact_id() NOT NULL,
    payload jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    -- Revoking a session updates every token of its family, and replacing
    -- recovery codes every code; each change is one event all the same.
    UNIQUE (transaction_id, payload)
);

COMMENT ON TABLE public.event_outbox IS 'Events not yet handed to the event broker; see 0007_event_outbox.sql.';

-- The notification only rings the relay's doorbell: it carries nothing, and
-- one is sent per transaction however many events it records. The relay also
-- looks on its own every few seconds, so a doorbell missed while it
-- reconnected delays an event, never loses it.
CREATE FUNCTION public.record_event(payload jsonb)
    RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    INSERT INTO event_outbox (payload) VALUES (payload) ON CONFLICT DO NOTHING;
    PERFORM pg_notify('event_outbox', '');
END;
$$;

-- The triggers of 0003_session_notices.sql and 0006_account_actions.sql stay
-- as they are; their functions now record events instead of notifying.
CREATE OR REPLACE FUNCTION public.announce_session_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM record_event(jsonb_build_object(
        'type', CASE WHEN NEW.revoked_at IS NULL THEN 'sessionStarted' ELSE 'sessionEnded' END,
        'userId', NEW.user_id,
        'sessionId', NEW.family_id
    ));
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.announce_sign_in_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM record_event(jsonb_build_object(
        'type', 'signInMethodsChanged',
        'userId', CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END
    ));
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.announce_account_sign_in_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    PERFORM record_event(jsonb_build_object(
        'type', 'signInMethodsChanged',
        'userId', NEW.id
    ));
    RETURN NULL;
END;
$$;

-- The relay hands events on within a second; one still waiting after five
-- minutes means the broker cannot be reached.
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
        )),
        (4, 'auth-event-outbox', (
            SELECT count(*) FROM event_outbox WHERE created_at < now() - interval '5 minutes'
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;
