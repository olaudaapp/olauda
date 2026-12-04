-- Automatic media screening can flag borderline uploads for superadmins without
-- attributing them to a reporting member, and can rotate sideways photos while
-- remembering the applied angle so the uploader can revert it.

ALTER TABLE public.reports
    ADD COLUMN automatic boolean NOT NULL DEFAULT false;

ALTER TABLE public.reports DROP CONSTRAINT reports_report_type_check;
ALTER TABLE public.reports
    ADD CONSTRAINT reports_report_type_check
        CHECK ((report_type = ANY (ARRAY['task'::text, 'message'::text, 'note'::text, 'media'::text])));

ALTER TABLE public.assets
    ADD COLUMN auto_rotation smallint CHECK (auto_rotation IN (90, 180, 270));
