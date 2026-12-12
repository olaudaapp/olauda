-- A member's schedule as a calendar feed their calendar app subscribes to.
-- Calendar apps fetch it without signing in, so the secret in its link is
-- the only credential: it is looked up by its SHA-256 digest and kept sealed
-- with the server's key, so the member can copy the link again later.
CREATE TABLE public.calendar_feeds (
    tenant_id    uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    user_id      uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,
    token_sealed text NOT NULL,
    created_at   timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX calendar_feeds_user_id_idx ON public.calendar_feeds (user_id);

-- Leaving a group, or being removed from it, ends the member's feed, so
-- joining again never revives an old link. Role changes update the row and
-- keep it.
CREATE OR REPLACE FUNCTION public.drop_calendar_feed_of_former_member()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    DELETE FROM calendar_feeds
    WHERE tenant_id = OLD.tenant_id AND user_id = OLD.user_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER drop_calendar_feed_of_former_member
    AFTER DELETE ON public.user_roles
    FOR EACH ROW
    WHEN (OLD.tenant_id IS NOT NULL)
    EXECUTE FUNCTION public.drop_calendar_feed_of_former_member();
