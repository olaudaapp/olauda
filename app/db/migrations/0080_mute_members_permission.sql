-- Muting moves out of managing members into its own permission, and managing
-- members now defaults to admins. Groups that stored a threshold for managing
-- members keep it for muting too, so no group widens who may mute by this
-- release alone.
UPDATE public.groups
SET permissions = permissions || jsonb_build_object('mute_members', permissions -> 'moderate_members')
WHERE permissions ? 'moderate_members'
  AND NOT permissions ? 'mute_members';
