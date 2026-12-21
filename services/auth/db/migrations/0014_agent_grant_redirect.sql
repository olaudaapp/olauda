-- Where the user agreed to send an assistant's codes. A registration may name
-- several addresses, so the list of connected assistants shows this one, not
-- just any of them. Grants from before have none until they are renewed.
ALTER TABLE public.agent_grants ADD COLUMN redirect_uri text;
