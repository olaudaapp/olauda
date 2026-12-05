-- Members choose how long a generated solution is, so an assignment keeps one
-- shared solution per length instead of one for everybody. The solutions made
-- so far were written at the standard length.
CREATE TABLE public.item_solutions (
    item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
    length text NOT NULL CHECK (length IN ('brief', 'standard', 'thorough')),
    solution text NOT NULL,
    generated_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (item_id, length)
);

INSERT INTO public.item_solutions (item_id, length, solution, generated_at)
SELECT id, 'standard', solution, COALESCE(solution_generated_at, now())
  FROM public.items
 WHERE solution IS NOT NULL;

ALTER TABLE public.items
    DROP COLUMN solution,
    DROP COLUMN solution_generated_at;
