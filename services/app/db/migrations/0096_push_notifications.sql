-- Push notifications for the native apps (src/push.rs). Each notification is
-- encrypted for the device it goes to (RFC 8291), so Apple and Google carry
-- only ciphertext, and the device's private key never leaves it.

-- A device that receives the account's notifications. It is bound to the
-- authorization server's session it registered in, so signing out, a
-- revocation or the session running out ends it.
CREATE TABLE public.push_devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    -- The session (`sid`) the app registered in; an app holds one session.
    session_id uuid NOT NULL UNIQUE,
    service text NOT NULL CHECK (service IN ('apns', 'apns-sandbox', 'fcm')),
    -- The store build or the debug build, which Apple addresses apart.
    app text NOT NULL CHECK (app IN ('store', 'debug')),
    -- The address Apple or Google gave the app on this device.
    token text NOT NULL UNIQUE,
    -- The device's P-256 key, uncompressed, which notifications are
    -- encrypted to.
    public_key bytea NOT NULL CHECK (octet_length(public_key) = 65),
    -- The secret the device shares with the API for its notifications,
    -- sealed with the server's key.
    auth_secret text NOT NULL,
    registered_at timestamptz NOT NULL DEFAULT now(),
    -- Renewed whenever the app starts or comes back; a device unseen for
    -- longer than a session lasts unused has no session anymore.
    last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_push_devices_user_id ON public.push_devices (user_id);
CREATE INDEX idx_push_devices_last_seen_at ON public.push_devices (last_seen_at);

-- What a group's members are told, kept until every device got it. Each
-- recipient reads it in their own language, so it holds what happened rather
-- than the text.
CREATE TABLE public.push_notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    notification jsonb NOT NULL,
    -- Past this, it is no longer worth telling.
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- One notification on its way to one device.
CREATE TABLE public.push_deliveries (
    notification_id uuid NOT NULL REFERENCES public.push_notifications (id) ON DELETE CASCADE,
    device_id uuid NOT NULL REFERENCES public.push_devices (id) ON DELETE CASCADE,
    attempts smallint NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (notification_id, device_id)
);

CREATE INDEX idx_push_deliveries_next_attempt_at ON public.push_deliveries (next_attempt_at);
CREATE INDEX idx_push_deliveries_device_id ON public.push_deliveries (device_id);

-- The server sends a delivery within a minute of its attempt falling due, so
-- one waiting for a quarter of an hour means the sender is not running.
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
        )),
        (11, 'push-delivery', (
            SELECT count(*) FROM push_deliveries
            WHERE next_attempt_at < now() - interval '15 minutes'
        ))
    ) AS backlog(position, job, overdue)
    ORDER BY backlog.position
$$;
