-- The dashboard is now the overview; its stored settings move to the new name,
-- which is the only one the API reads.
UPDATE public.users
   SET preferences = (preferences - 'dashboard')
                     || jsonb_build_object('overview', preferences -> 'dashboard')
 WHERE preferences ? 'dashboard';
