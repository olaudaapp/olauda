-- A task's category (assignment or exam) and its optional type within it
-- (such as homework, Dalton or a test) were stored as type and tag; the names
-- now say what they hold. Only one type can be chosen, so "tag" was misleading.
ALTER TABLE public.items DROP CONSTRAINT items_tag_check;
ALTER TABLE public.items DROP CONSTRAINT items_type_check;

ALTER TABLE public.items RENAME COLUMN type TO category;
ALTER TABLE public.items RENAME COLUMN tag TO type;

ALTER TABLE public.items
    ADD CONSTRAINT items_category_check
        CHECK (category = ANY (ARRAY['assignment'::text, 'exam'::text]));

ALTER TABLE public.items
    ADD CONSTRAINT items_type_check
        CHECK (
            type IS NULL
            OR (category = 'assignment' AND type = ANY (ARRAY[
                'homework'::text,
                'dalton'::text,
                'project'::text,
                'submission'::text,
                'preparation'::text
            ]))
            OR (category = 'exam' AND type = ANY (ARRAY[
                'written_exam'::text,
                'test'::text,
                'oral_exam'::text,
                'presentation'::text,
                'practical_exam'::text
            ]))
        );

ALTER INDEX public.idx_items_type RENAME TO idx_items_category;
ALTER INDEX public.idx_items_type_due RENAME TO idx_items_category_due;
ALTER INDEX public.idx_items_tag RENAME TO idx_items_type;

-- Reported task snapshots carry the same two values in JSON, which the server
-- reads back into ReportedTaskDto.
UPDATE public.reports
   SET details = (details - 'itemType' - 'itemTag')
                 || jsonb_build_object(
                        'itemCategory', details -> 'itemType',
                        'itemType', COALESCE(details -> 'itemTag', 'null'::jsonb)
                    )
 WHERE report_type = 'task'
   AND details ? 'itemType';
