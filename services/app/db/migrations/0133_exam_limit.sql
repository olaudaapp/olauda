-- Whether the group limits how many written exams a student writes on one
-- day, so that one too many is asked about. NULL for a group that never chose:
-- then the school law of its region decides, which the API knows
-- (`common::school_rules`), as it does how many the limit is.
ALTER TABLE public.groups
    ADD COLUMN limits_exams boolean;
