-- Where a group's school is, as OpenHolidays names it, so its schedule knows
-- the public and school holidays its members most likely have. A country
-- alone keeps only its nationwide holidays; a subdivision (a state, canton or
-- town) and a group (such as a Dutch region or a Belgian community) narrow it
-- down. Optional: without it, the schedule shows every week as a school week.
ALTER TABLE public.groups
    ADD COLUMN holiday_country text
        CONSTRAINT groups_holiday_country_check CHECK (holiday_country ~ '^[A-Z]{2}$'),
    ADD COLUMN holiday_subdivision text
        CONSTRAINT groups_holiday_subdivision_check CHECK (char_length(holiday_subdivision) <= 32),
    ADD COLUMN holiday_group text
        CONSTRAINT groups_holiday_group_check CHECK (char_length(holiday_group) <= 32),
    ADD CONSTRAINT groups_holiday_region_needs_country_check
        CHECK (holiday_country IS NOT NULL
               OR (holiday_subdivision IS NULL AND holiday_group IS NULL));
