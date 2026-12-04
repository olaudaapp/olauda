-- Hidden assignment solvability flag and shared AI-generated solution.
ALTER TABLE public.items
    ADD COLUMN solvable boolean NOT NULL DEFAULT false,
    ADD COLUMN solution text,
    ADD COLUMN solution_generated_at timestamp with time zone;
