-- When on its day a task is due (lesson, period, or deadline/clock time),
-- individual date ranges for oral/practical exams and presentations, and exam
-- durations in minutes. Existing tasks keep NULLs and behave as before.
ALTER TABLE public.items
    ADD COLUMN due_time_kind text,
    ADD COLUMN due_slot smallint,
    ADD COLUMN due_time_mins smallint,
    ADD COLUMN due_latest_date date,
    ADD COLUMN individual_in_lessons boolean,
    ADD COLUMN length_mins smallint,
    ADD CONSTRAINT items_due_time_check CHECK (
        (due_time_kind IS NULL AND due_slot IS NULL AND due_time_mins IS NULL)
        OR (due_time_kind = 'lesson' AND due_slot IS NULL AND due_time_mins IS NULL)
        OR (due_time_kind = 'period' AND due_slot BETWEEN 1 AND 15 AND due_time_mins IS NULL)
        OR (due_time_kind = 'time' AND due_time_mins BETWEEN 0 AND 1439 AND due_slot IS NULL)
    ),
    ADD CONSTRAINT items_individual_dates_check CHECK (
        (due_latest_date IS NULL AND individual_in_lessons IS NULL)
        OR (
            due_latest_date IS NOT NULL
            AND individual_in_lessons IS NOT NULL
            AND category = 'exam'
            AND type IN ('oral_exam', 'presentation', 'practical_exam')
            AND due_time_kind IS NULL
        )
    ),
    ADD CONSTRAINT items_length_mins_check CHECK (
        length_mins IS NULL
        OR (category = 'exam' AND length_mins BETWEEN 5 AND 360 AND length_mins % 5 = 0)
    );
