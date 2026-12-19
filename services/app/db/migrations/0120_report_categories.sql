-- A member can pick what a report is about from a fixed list, besides
-- describing it in their own words. Both stay optional, and reports filed
-- before have neither.
ALTER TABLE public.reports
    ADD COLUMN category text
        CONSTRAINT reports_category_check
            CHECK (category IN ('spam', 'offensive', 'bullying', 'personal_info', 'explicit'));
