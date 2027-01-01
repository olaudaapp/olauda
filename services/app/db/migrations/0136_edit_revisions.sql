-- Counts the edits of a task and of a group's schedule, so that saving one can
-- tell whether someone else changed it since it was opened. `updated_at` can't:
-- a new file or a solution moves it as well.
ALTER TABLE public.items ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE public.groups ADD COLUMN schedule_revision integer NOT NULL DEFAULT 1;
