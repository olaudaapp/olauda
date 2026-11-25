-- Task types narrow down to assignments and exams, with an optional tag naming
-- the more specific kind (such as homework or Dalton for assignments, or a
-- test or presentation for exams).
ALTER TABLE public.items
    ADD COLUMN tag text;

ALTER TABLE public.items
    DROP CONSTRAINT items_type_check;

-- Keep each existing task's updated_at untouched while its legacy type moves
-- into type + tag.
ALTER TABLE public.items DISABLE TRIGGER trg_items_updated_at;

UPDATE public.items
   SET tag = type,
       type = 'assignment'
 WHERE type IN ('homework', 'dalton');

ALTER TABLE public.items ENABLE TRIGGER trg_items_updated_at;

ALTER TABLE public.items
    ADD CONSTRAINT items_type_check
        CHECK (type = ANY (ARRAY['assignment'::text, 'exam'::text]));

ALTER TABLE public.items
    ADD CONSTRAINT items_tag_check
        CHECK (
            tag IS NULL
            OR (type = 'assignment' AND tag = ANY (ARRAY[
                'homework'::text,
                'dalton'::text,
                'project'::text,
                'submission'::text,
                'preparation'::text
            ]))
            OR (type = 'exam' AND tag = ANY (ARRAY[
                'written_exam'::text,
                'test'::text,
                'oral_exam'::text,
                'presentation'::text,
                'practical_exam'::text
            ]))
        );

CREATE INDEX idx_items_tag ON public.items (tag) WHERE (tag IS NOT NULL);

-- Reported task snapshots carry the task's type (and now tag) in JSON, which
-- the server reads back into ReportedTaskDto.
UPDATE public.reports
   SET details = jsonb_set(
           jsonb_set(details, '{itemType}', '"assignment"'::jsonb),
           '{itemTag}',
           to_jsonb(details ->> 'itemType')
       )
 WHERE report_type = 'task'
   AND details ->> 'itemType' IN ('homework', 'dalton');
