-- A session remembers the browser sign-in it was started from, and ending the
-- session ends that sign-in too, whichever way it ends: signing out, a
-- revocation from the session list or by a superadmin, reuse detection.
-- Otherwise `/authorize` would hand the browser a new code at once, and a
-- session ended from another device would be signed in again without anyone
-- signing in.
--
-- No foreign keys: the browser sign-in may end before its sessions, and an
-- id that points nowhere deletes nothing.
ALTER TABLE public.authorization_codes ADD COLUMN browser_session_id uuid;
ALTER TABLE public.refresh_tokens ADD COLUMN browser_session_id uuid;

CREATE FUNCTION public.end_browser_sign_in_of_session()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    DELETE FROM browser_sessions WHERE id = NEW.browser_session_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER refresh_tokens_end_browser_sign_in
    AFTER UPDATE OF revoked_at ON public.refresh_tokens
    FOR EACH ROW
    WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL
          AND NEW.browser_session_id IS NOT NULL)
    EXECUTE FUNCTION public.end_browser_sign_in_of_session();
