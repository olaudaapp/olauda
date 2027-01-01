-- What superadmins are told about by push and email: one row per problem, from
-- the first check that found it until it is over.
CREATE TABLE public.admin_alerts (
    concern text PRIMARY KEY,
    first_seen_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL,
    pushed_at timestamptz,
    emailed_at timestamptz
);

-- A push to the superadmins, which brings its text along.
ALTER TABLE push_deliveries
    ADD COLUMN alert text,
    DROP CONSTRAINT push_deliveries_check,
    ADD CONSTRAINT push_deliveries_check CHECK (
        num_nonnulls(tenant_id, system_id, alert) = 1
        AND (tenant_id IS NOT NULL OR (announcement_id IS NULL AND courses IS NULL))
    );

CREATE OR REPLACE VIEW push_targets AS
SELECT q.id, d.session_id, d.registration, COALESCE(g.name, 'Olauda') AS title,
       COALESCE(a.content, s.content, q.alert) AS announcement,
       u.preferences->>'language' AS language,
       (NOT EXISTS (SELECT FROM banned_users WHERE user_id = u.id)
        AND NOT EXISTS (SELECT FROM ended_sessions WHERE session_id = d.session_id)
        AND CASE WHEN q.alert IS NOT NULL THEN
            EXISTS (SELECT FROM user_roles WHERE user_id = u.id AND tenant_id IS NULL)
        WHEN q.system_id IS NOT NULL THEN
            s.id IS NOT NULL AND s.starts_at <= now() AND (s.ends_at IS NULL OR s.ends_at > now())
            AND s.created_by IS DISTINCT FROM u.id
            AND wants_push(u.preferences, 'announcements')
            AND NOT EXISTS (SELECT FROM system_announcement_reads
                            WHERE announcement_id = s.id AND user_id = u.id)
        ELSE
            m.user_id IS NOT NULL AND m.assigned_at <= q.created_at
            AND m.notifications
            AND wants_push(u.preferences,
                           CASE WHEN q.announcement_id IS NULL THEN 'scheduleChanges'
                                ELSE 'announcements' END)
            AND receives_push(m, q.courses) AND g.banned_at IS NULL
            AND (q.announcement_id IS NULL OR a.id IS NOT NULL)
            AND NOT EXISTS (SELECT FROM user_announcement_read_status
                            WHERE announcement_id = a.id AND user_id = u.id)
        END) AS eligible
FROM push_deliveries q
JOIN push_devices d ON d.session_id = q.session_id
JOIN users u ON u.id = d.user_id
LEFT JOIN groups g ON g.id = q.tenant_id
LEFT JOIN user_roles m ON m.tenant_id = g.id AND m.user_id = u.id
LEFT JOIN announcements a ON a.id = q.announcement_id AND a.tenant_id = g.id
LEFT JOIN system_announcements s ON s.id = q.system_id;
