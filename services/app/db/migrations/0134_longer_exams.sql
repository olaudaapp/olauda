-- An exam can last up to 8 hours instead of 6.
ALTER TABLE public.items
    DROP CONSTRAINT items_length_mins_check,
    ADD CONSTRAINT items_length_mins_check CHECK (
        length_mins IS NULL
        OR (category = 'exam' AND length_mins BETWEEN 5 AND 480 AND length_mins % 5 = 0)
    );
