-- The address is a copy of the authorization server's, which alone keeps it
-- unique. Once addresses can change, the copy may lag behind for a moment, and
-- another account must not be refused over an address its holder gave up.
ALTER TABLE public.users DROP CONSTRAINT users_email_key;
