-- Every session that starts or ends is announced on `session_changes`,
-- whichever path changed it (a sign-in, a sign-out, a revocation, a password
-- reset). Postgres delivers notifications only once the transaction commits,
-- so a rolled-back change is never announced; src/session_notices.rs passes
-- them on to the API, which ends its web sessions and updates open screens.
CREATE FUNCTION public.announce_session_change()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    -- Identical payloads within a transaction arrive once, so revoking a
    -- whole family announces it once.
    PERFORM pg_notify('session_changes', json_build_object(
        'userId', NEW.user_id,
        'sessionId', NEW.family_id,
        'ended', NEW.revoked_at IS NOT NULL
    )::text);
    RETURN NULL;
END;
$$;

-- The first token of a family is the session's start; rotations are not.
CREATE TRIGGER refresh_tokens_session_started
    AFTER INSERT ON public.refresh_tokens
    FOR EACH ROW
    WHEN (NEW.parent_id IS NULL)
    EXECUTE FUNCTION public.announce_session_change();

CREATE TRIGGER refresh_tokens_session_ended
    AFTER UPDATE OF revoked_at ON public.refresh_tokens
    FOR EACH ROW
    WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
    EXECUTE FUNCTION public.announce_session_change();
