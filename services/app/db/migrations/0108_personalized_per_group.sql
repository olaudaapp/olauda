-- Course filtering is per group, alongside the member's course selection.
-- Leaving a group drops the membership row, so rejoining starts with the
-- default (only the member's courses shown).
ALTER TABLE public.user_roles
    ADD COLUMN personalized boolean NOT NULL DEFAULT true;

UPDATE public.user_roles ur
SET personalized = u.personalized
FROM public.users u
WHERE u.id = ur.user_id
  AND ur.tenant_id IS NOT NULL;

ALTER TABLE public.users
    DROP COLUMN personalized;
