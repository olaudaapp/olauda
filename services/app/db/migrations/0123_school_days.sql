-- The weekdays a group has school on, numbered from Monday = 1 to Sunday = 7,
-- as not every school runs from Monday to Friday. Lessons on a day turned off
-- stay in the timetable, unseen, until it is turned on again.
ALTER TABLE public.groups
    ADD COLUMN school_days integer[] DEFAULT '{1,2,3,4,5}' NOT NULL
        CONSTRAINT groups_school_days_check
        CHECK (cardinality(school_days) BETWEEN 1 AND 7
               AND school_days <@ '{1,2,3,4,5,6,7}');
