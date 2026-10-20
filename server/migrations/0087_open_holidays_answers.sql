-- What OpenHolidays answered, kept so a deploy or restart starts with every
-- answer it already had instead of asking OpenHolidays again while a member
-- waits (src/common/open_holidays/kept.rs). The key names the question: the
-- countries, one country's places, or one country's holidays of a year.
CREATE TABLE public.open_holidays_answers (
    key text PRIMARY KEY,
    answer jsonb NOT NULL,
    fetched_at timestamptz NOT NULL
);
