-- The overview is now home; its stored settings move to the new name,
-- which is the only one the API reads.
UPDATE public.users
   SET preferences = (preferences - 'overview')
                     || jsonb_build_object('home', preferences -> 'overview')
 WHERE preferences ? 'overview';
