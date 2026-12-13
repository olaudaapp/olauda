-- One installation per native sign-in. Replacing a device's account must
-- discard any undelivered notifications belonging to the old session.
CREATE TABLE push_devices (
    session_id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    registration text NOT NULL,
    renewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_devices_user ON push_devices(user_id);

-- Announcements already visible when this migration runs must not be replayed.
ALTER TABLE system_announcements ADD COLUMN push_pending boolean NOT NULL DEFAULT false;
UPDATE system_announcements SET push_pending = true WHERE starts_at > now();
ALTER TABLE system_announcements ALTER COLUMN push_pending SET DEFAULT true;
CREATE INDEX system_push_due ON system_announcements(starts_at) WHERE push_pending;

CREATE TABLE push_deliveries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES push_devices(session_id) ON DELETE CASCADE,
    tenant_id uuid REFERENCES groups(id) ON DELETE CASCADE,
    system_id uuid REFERENCES system_announcements(id) ON DELETE CASCADE,
    announcement_id uuid REFERENCES announcements(id) ON DELETE CASCADE,
    -- NULL covers the whole group. Otherwise at least one course must be visible.
    courses uuid[],
    created_at timestamptz NOT NULL DEFAULT now(),
    due_at timestamptz NOT NULL DEFAULT now(),
    attempts integer NOT NULL DEFAULT 0,
    CHECK ((tenant_id IS NOT NULL AND system_id IS NULL) OR
           (tenant_id IS NULL AND system_id IS NOT NULL AND announcement_id IS NULL AND courses IS NULL))
);
CREATE INDEX push_due ON push_deliveries(due_at);
CREATE INDEX push_session ON push_deliveries(session_id);
CREATE INDEX push_group ON push_deliveries(tenant_id);
CREATE INDEX push_system ON push_deliveries(system_id);
CREATE INDEX push_announcement ON push_deliveries(announcement_id);

-- The client splits a regular group's subject lesson into the courses
-- the member takes. In an Abitur group an unbound lesson is shared.
CREATE FUNCTION lesson_push_courses(tenant uuid, subject uuid, course uuid)
RETURNS uuid[] LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN course IS NOT NULL THEN ARRAY[course] ELSE (
        SELECT array_agg(c.id) FROM courses c JOIN groups g ON g.id = c.tenant_id
        WHERE c.tenant_id = tenant AND c.subject_id = subject AND g.group_type = 'regular'
    ) END
$$;

-- Match ScheduleService::enrolled_courses both when queueing and when
-- delivering. A membership may have ended or changed in between.
CREATE FUNCTION receives_push(member user_roles, courses uuid[])
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT courses IS NULL OR NOT (member.personalized AND member.done_course_setup)
        OR EXISTS (
            SELECT FROM user_courses uc
            WHERE uc.user_id = member.user_id AND uc.course_id = ANY(courses)
        )
$$;

CREATE VIEW push_targets AS
SELECT q.id, d.session_id, d.registration, COALESCE(g.name, 'Olauda') AS title,
       COALESCE(a.content, s.content) AS announcement, u.preferences->>'language' AS language,
       (NOT EXISTS (SELECT FROM banned_users WHERE user_id = u.id)
        AND NOT EXISTS (SELECT FROM ended_sessions WHERE session_id = d.session_id)
        AND CASE WHEN q.system_id IS NOT NULL THEN
            s.id IS NOT NULL AND s.starts_at <= now() AND (s.ends_at IS NULL OR s.ends_at > now())
            AND s.created_by IS DISTINCT FROM u.id
            AND NOT EXISTS (SELECT FROM system_announcement_reads
                            WHERE announcement_id = s.id AND user_id = u.id)
        ELSE
            m.user_id IS NOT NULL AND m.assigned_at <= q.created_at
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
