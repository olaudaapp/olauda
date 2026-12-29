-- A group's schedule has a history. Its timetables follow each other, each in
-- effect from its first day until the day before the next one's: past weeks
-- keep the lessons and times they had, and a timetable can be entered before
-- it starts.
--
-- `schedules` splits in two. A lesson is one subject, or one of its courses,
-- on one weekday, and stays the same lesson from one timetable to the next, so
-- the changes, notes and homework naming it stay with it. When and where it
-- takes place is up to the timetable.

ALTER TABLE public.schedules RENAME TO lessons;
ALTER TABLE public.lessons RENAME CONSTRAINT timetables_pkey TO lessons_pkey;
ALTER TABLE public.lessons RENAME CONSTRAINT timetables_tenant_id_fkey TO lessons_tenant_id_fkey;
ALTER TABLE public.lessons RENAME CONSTRAINT timetables_subject_id_fkey TO lessons_subject_id_fkey;
ALTER TABLE public.lessons RENAME CONSTRAINT schedules_dalton_check TO lessons_dalton_check;
ALTER TABLE public.lessons RENAME CONSTRAINT schedules_id_tenant_id_key TO lessons_id_tenant_id_key;
ALTER INDEX public.idx_timetables_tenant_id RENAME TO idx_lessons_tenant_id;
ALTER INDEX public.idx_timetables_subject_id RENAME TO idx_lessons_subject_id;
ALTER INDEX public.idx_schedules_course_id RENAME TO idx_lessons_course_id;
ALTER TRIGGER trg_timetables_updated_at ON public.lessons RENAME TO trg_lessons_updated_at;

CREATE TABLE public.timetables (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    -- NULL for the group's first, which every group has: it covers all days
    -- before the second one starts.
    starts_on date,
    schedule_config jsonb NOT NULL
        DEFAULT '{"breaks": {}, "startTime": "08:00", "totalSlots": 8, "lessonDurationMins": 45}',
    -- The weekdays with school, from Monday = 1 to Sunday = 7. Lessons on a day
    -- turned off stay in the timetable, unseen, until it is turned on again.
    school_days integer[] NOT NULL DEFAULT '{1,2,3,4,5}'
        CONSTRAINT timetables_school_days_check
        CHECK (cardinality(school_days) BETWEEN 1 AND 7
               AND school_days <@ '{1,2,3,4,5,6,7}'),
    -- Whether lessons can take place only in A or only in B weeks. Which week
    -- is which is the same for all of a group's timetables (`groups.ab_weeks`).
    has_ab_weeks boolean NOT NULL DEFAULT false,
    -- When its lessons were first entered.
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT timetables_id_tenant_id_key UNIQUE (id, tenant_id),
    CONSTRAINT timetables_tenant_id_starts_on_key
        UNIQUE NULLS NOT DISTINCT (tenant_id, starts_on)
);

CREATE TABLE public.timetable_lessons (
    timetable_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    slot integer NOT NULL,
    duration integer NOT NULL DEFAULT 1,
    room text,
    -- NULL for a lesson of every week. A timetable without A and B weeks keeps
    -- what its lessons have here, unseen, until it has them again.
    ab_week text
        CONSTRAINT timetable_lessons_ab_week_check CHECK (ab_week IN ('A', 'B')),
    PRIMARY KEY (timetable_id, lesson_id),
    CONSTRAINT timetable_lessons_timetable_fkey
        FOREIGN KEY (timetable_id, tenant_id)
        REFERENCES public.timetables (id, tenant_id) ON DELETE CASCADE,
    CONSTRAINT timetable_lessons_lesson_fkey
        FOREIGN KEY (lesson_id, tenant_id)
        REFERENCES public.lessons (id, tenant_id) ON DELETE CASCADE
);

CREATE INDEX idx_timetable_lessons_lesson ON public.timetable_lessons (lesson_id);

INSERT INTO public.timetables
    (tenant_id, schedule_config, school_days, has_ab_weeks, created_at)
SELECT g.id, g.schedule_config, g.school_days, g.ab_weeks IS NOT NULL,
       COALESCE((SELECT min(l.created_at) FROM public.lessons l WHERE l.tenant_id = g.id),
                g.created_at, now())
FROM public.groups g;

INSERT INTO public.timetable_lessons
    (timetable_id, lesson_id, tenant_id, slot, duration, room, ab_week)
SELECT t.id, l.id, l.tenant_id, l.slot, l.duration, l.room, l.ab_week
FROM public.lessons l
JOIN public.timetables t ON t.tenant_id = l.tenant_id;

ALTER TABLE public.lessons
    DROP COLUMN slot,
    DROP COLUMN duration,
    DROP COLUMN room,
    DROP COLUMN ab_week,
    -- What a lesson of an earlier timetable was, once its subject or course is
    -- deleted. The course's id still tells who took it.
    ADD COLUMN former_subject_name text,
    ADD COLUMN former_course_name text,
    ADD COLUMN former_course_id uuid,
    DROP CONSTRAINT schedules_course_id_fkey,
    ADD CONSTRAINT lessons_course_id_fkey
        FOREIGN KEY (course_id) REFERENCES public.courses (id) ON DELETE SET NULL;

-- Nor does a past week forget that one course had a change once it is deleted.
ALTER TABLE public.schedule_subs DROP CONSTRAINT schedule_subs_course_id_fkey;

-- `ab_weeks` stays with the group: once known, it is known for past weeks too.
ALTER TABLE public.groups
    DROP COLUMN schedule_config,
    DROP COLUMN school_days;

-- The timetable in effect on a day.
CREATE FUNCTION public.timetable_on(tenant uuid, day date)
    RETURNS uuid
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT id FROM timetables
    WHERE tenant_id = tenant AND (starts_on IS NULL OR starts_on <= day)
    ORDER BY starts_on DESC NULLS LAST
    LIMIT 1
$$;

-- The timetable in effect today, where the group's school is, and every one
-- still to come: what a change that is no correction applies to.
CREATE FUNCTION public.timetables_from_today(tenant uuid)
    RETURNS SETOF uuid
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT t.id
    FROM groups g
    CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE g.time_zone)::date AS day) today
    JOIN timetables t ON t.tenant_id = g.id
    WHERE g.id = tenant
      AND (t.starts_on > today.day OR t.id = timetable_on(tenant, today.day))
$$;

-- The weekdays with school from today on, under any of these timetables.
CREATE FUNCTION public.school_days_from_today(tenant uuid)
    RETURNS integer[]
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT array_agg(DISTINCT day ORDER BY day)
    FROM timetables t, unnest(t.school_days) AS day
    WHERE t.id IN (SELECT timetables_from_today(tenant))
$$;

-- Days with the timetable's shorter times (`shortDay` in its configuration),
-- such as in a heat wave. Both dates are included.
CREATE TABLE public.short_days (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    start_date date NOT NULL,
    end_date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT short_days_dates_check CHECK (start_date <= end_date)
);

CREATE INDEX short_days_tenant_id_end_date_idx ON public.short_days (tenant_id, end_date);

-- The course a member takes of each of a group's subjects they chose one of.
CREATE FUNCTION public.taken_courses(member uuid, tenant uuid)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT COALESCE(jsonb_object_agg(uc.subject_id, uc.course_id), '{}')
    FROM user_courses uc
    JOIN courses c ON c.id = uc.course_id
    WHERE uc.user_id = member AND c.tenant_id = tenant
$$;

-- The courses a member took until a day, kept once they take others: a past
-- week then still shows the lessons they had. Written as `taken_courses`
-- returns them; the ids outlive their subjects and courses.
CREATE TABLE public.past_course_choices (
    membership_id uuid NOT NULL REFERENCES public.user_roles (id) ON DELETE CASCADE,
    last_day date NOT NULL,
    courses jsonb NOT NULL,
    PRIMARY KEY (membership_id, last_day)
);

-- When a member last changed their courses; NULL if that was never recorded.
ALTER TABLE public.user_roles
    ADD COLUMN courses_chosen_at timestamptz;

-- A new timetable's notification names the day it starts.
ALTER TABLE push_deliveries
    ADD COLUMN timetable_starts_on date;

-- How many days a group keeps its tasks and schedule changes after their day;
-- NULL for what is usual for its type.
ALTER TABLE public.groups
    ADD COLUMN kept_days integer
        CONSTRAINT groups_kept_days_check CHECK (kept_days IN (90, 365, 730));

-- A class keeps them for up to a year. The finals of the upper school go back
-- two years, so it can keep them for as long and does unless it chose less.
CREATE FUNCTION public.kept_days_of(group_type text, chosen integer)
    RETURNS integer
    LANGUAGE sql
    IMMUTABLE
AS $$
    SELECT CASE group_type
        WHEN 'abitur' THEN COALESCE(chosen, 730)
        ELSE LEAST(COALESCE(chosen, 365), 365)
    END
$$;

CREATE OR REPLACE FUNCTION public.cleanup_old_items()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM items item
    USING groups g
    WHERE g.id = item.tenant_id
      AND item.due_date
          < now() - make_interval(days => kept_days_of(g.group_type, g.kept_days));
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_old_schedule_subs()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM schedule_subs sub
    USING lessons lesson, groups g
    WHERE lesson.id = sub.lesson_id
      AND g.id = sub.tenant_id
      AND schedule_sub_date(sub.week_start, sub.day, lesson.day)
          < current_date - kept_days_of(g.group_type, g.kept_days);
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- Same function as in 0129, with the periods of tasks and schedule changes
-- taken from their group.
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
        (4, 'cleanup-share-links', (
            SELECT (SELECT count(*) FROM share_links WHERE expires_at < cutoff.at)
                 + (SELECT count(*) FROM join_requests WHERE expires_at < cutoff.at)
        )),
        (5, 'cleanup-user-activity', (
            SELECT count(*) FROM user_activity WHERE created_at < cutoff.at - interval '28 days'
        )),
        (6, 'cleanup-security-events', (
            SELECT count(*) FROM security_events
            WHERE created_at < cutoff.at - security_events_retention()
        )),
        (7, 'cleanup-old-items', (
            SELECT count(*) FROM items item
            JOIN groups g ON g.id = item.tenant_id
            WHERE item.due_date
                  < cutoff.at - make_interval(days => kept_days_of(g.group_type, g.kept_days))
        )),
        (8, 'cleanup-old-schedule-subs', (
            SELECT count(*) FROM schedule_subs sub
            JOIN lessons lesson ON lesson.id = sub.lesson_id
            JOIN groups g ON g.id = sub.tenant_id
            WHERE schedule_sub_date(sub.week_start, sub.day, lesson.day)
                  < cutoff.at::date - kept_days_of(g.group_type, g.kept_days)
        )),
        (9, 'cleanup-old-homework-lessons', (
            SELECT count(*) FROM homework_lessons
            WHERE lesson_date < (cutoff.at - interval '365 days')::date
        )),
        (10, 'cleanup-recap-days', (
            SELECT count(*) FROM recap_days WHERE day < (cutoff.at - interval '15 days')::date
        )),
        (11, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (12, 'cleanup-decided-reports', (
            SELECT count(*) FROM reports WHERE decided_at < cutoff.at - interval '90 days'
        )),
        (13, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (14, 'database-backup', (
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
