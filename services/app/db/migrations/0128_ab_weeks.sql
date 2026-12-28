-- Some schools alternate between A and B weeks, with lessons that take place
-- in only one of the two. `ab_weeks` lists Mondays, each with what its week
-- is, and from each the weeks alternate until the next one: one entry is
-- enough, and another covers where a school starts anew, such as after
-- holidays. NULL for the many groups whose weeks are all alike.
ALTER TABLE public.groups
    ADD COLUMN ab_weeks jsonb
        CONSTRAINT groups_ab_weeks_check
        CHECK (jsonb_typeof(ab_weeks) = 'array' AND ab_weeks <> '[]');

-- NULL for a lesson of every week. A group that turns A and B weeks off keeps
-- what its lessons have here, unseen, until it turns them on again.
ALTER TABLE public.schedules
    ADD COLUMN ab_week text
        CONSTRAINT schedules_ab_week_check CHECK (ab_week IN ('A', 'B'));
