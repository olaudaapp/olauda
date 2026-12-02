-- After a lesson, the overview asks its members whether it gave homework. The
-- answers, weighed against each other and against tasks added for it, settle
-- each lesson; the settled lessons of a course tell whether its teacher
-- usually gives homework, so the question stops coming where the answer is
-- clear. A course stands in for its teacher, a subject for a lesson of the
-- whole subject.
CREATE TABLE public.homework_lessons (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    -- A lesson recurs every week, so the date says which of its occurrences.
    -- The occurrence stays when the lesson leaves the schedule, as part of
    -- its course's record.
    lesson_id uuid,
    lesson_date date NOT NULL,
    subject_id uuid NOT NULL,
    course_id uuid,
    starts_at timestamptz NOT NULL,
    -- When the course's next lesson starts. Homework added from the start of
    -- this lesson until then counts as this lesson's; unknown when no lesson
    -- follows within two weeks.
    next_lesson_at timestamptz,
    -- What the lesson turned out to give, once that was clear enough; it
    -- stays null for a lesson settled without a clear answer.
    outcome text,
    settled_at timestamptz,
    -- A written or practical exam was due in the lesson, which says nothing
    -- about what the teacher usually does.
    exam_due boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT homework_lessons_outcome_check
        CHECK (outcome IN ('homework', 'none')),
    CONSTRAINT homework_lessons_outcome_needs_settling_check
        CHECK (outcome IS NULL OR settled_at IS NOT NULL),
    CONSTRAINT homework_lessons_lesson_tenant_fkey
        FOREIGN KEY (lesson_id, tenant_id) REFERENCES public.schedules (id, tenant_id)
        ON DELETE SET NULL (lesson_id),
    -- A deleted subject or course takes its record along: another teacher's
    -- lessons would not be told apart from its own.
    CONSTRAINT homework_lessons_subject_tenant_fkey
        FOREIGN KEY (subject_id, tenant_id) REFERENCES public.subjects (id, tenant_id)
        ON DELETE CASCADE,
    CONSTRAINT homework_lessons_course_subject_fkey
        FOREIGN KEY (course_id, subject_id) REFERENCES public.courses (id, subject_id)
        ON DELETE CASCADE
);

CREATE UNIQUE INDEX homework_lessons_occurrence_key
    ON public.homework_lessons (lesson_id, lesson_date);

CREATE INDEX idx_homework_lessons_course_record
    ON public.homework_lessons (tenant_id, subject_id, course_id, lesson_date DESC)
    WHERE outcome IS NOT NULL AND NOT exam_due;

CREATE INDEX idx_homework_lessons_unsettled
    ON public.homework_lessons (tenant_id)
    WHERE settled_at IS NULL;

CREATE INDEX idx_homework_lessons_lesson_date
    ON public.homework_lessons (lesson_date);

-- One answer per member and lesson. 'dismissed' hides the question for the
-- member without counting as an answer.
CREATE TABLE public.homework_answers (
    homework_lesson_id uuid NOT NULL REFERENCES public.homework_lessons (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    answer text NOT NULL,
    answered_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (homework_lesson_id, user_id),
    CONSTRAINT homework_answers_answer_check
        CHECK (answer IN ('yes', 'no', 'dismissed'))
);

CREATE INDEX idx_homework_answers_user
    ON public.homework_answers (user_id, answered_at DESC);

-- Suggestions only look at what the user did after this: questions dismissed
-- in a row, and how often their answers matched the outcome.
ALTER TABLE public.users
    ADD COLUMN suggestions_reset_at timestamptz;

-- A course's record looks back about a school year; older lessons, and the
-- answers given to them, are deleted.
CREATE FUNCTION public.cleanup_old_homework_lessons()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM homework_lessons WHERE lesson_date < current_date - 365;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- Same function as in 0094, with the new job added.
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
        (8, 'cleanup-old-homework-lessons', (
            SELECT count(*) FROM homework_lessons
            WHERE lesson_date < (cutoff.at - interval '365 days')::date
        )),
        (9, 'cleanup-system-announcements', (
            SELECT count(*) FROM system_announcements WHERE ends_at < cutoff.at
        )),
        (10, 'asset-sweep', (
            SELECT CASE
                WHEN EXISTS (
                    SELECT 1 FROM worker_heartbeats
                    WHERE worker = 'asset-sweep' AND succeeded_at > now() - interval '30 minutes'
                ) THEN 0
                ELSE (SELECT count(*) FROM orphaned_assets())
            END
        )),
        -- One missed day: the backup runs daily, with an hour to spare.
        (11, 'database-backup', (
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
        RAISE NOTICE 'pg_cron is not loaded for this database, so no cleanup job is scheduled.';
        RETURN;
    END IF;

    PERFORM cron.schedule('cleanup-old-homework-lessons', '55 */6 * * *',
        $job$SELECT public.cleanup_old_homework_lessons()$job$);
END
$migration$;
