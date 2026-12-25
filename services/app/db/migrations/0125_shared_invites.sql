-- Invite links that admit several people, next to those that admit one. Every
-- invite admits max_uses people, and used_at is set once the last of them
-- joined, so "not used up" stays the same check for both. used_by names who
-- used an invite for one person; an invite for several only counts.
ALTER TABLE public.group_invites
    ADD COLUMN max_uses integer DEFAULT 1 NOT NULL,
    ADD COLUMN use_count integer DEFAULT 0 NOT NULL;

UPDATE public.group_invites SET use_count = 1 WHERE used_at IS NOT NULL;

ALTER TABLE public.group_invites
    ADD CONSTRAINT group_invites_use_count_check
        CHECK (use_count BETWEEN 0 AND max_uses);
