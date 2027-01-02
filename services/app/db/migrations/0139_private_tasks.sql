-- The only member who sees a task, always its author, or NULL for one the whole
-- group sees. Nobody could reach a private task without its author's account, so
-- it goes with it, while the group keeps the others.
--
-- A server that doesn't know the column shows private tasks to everyone. The
-- release that adds it therefore only hides them, and a later one lets members
-- create them: going back from that one then leaves them hidden.
ALTER TABLE public.items
    ADD COLUMN visible_to uuid REFERENCES public.users (id) ON DELETE CASCADE,
    ADD CONSTRAINT items_private_to_author_check CHECK (visible_to = created_by);

CREATE INDEX items_visible_to_idx ON public.items (visible_to) WHERE visible_to IS NOT NULL;

-- To everyone else, a task that becomes private is as good as deleted. What was
-- shared of it goes the way it goes with a deleted one.
CREATE FUNCTION public.end_shares_of_private_item()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    DELETE FROM share_links WHERE item_id = NEW.id;
    UPDATE join_requests SET item_id = NULL WHERE item_id = NEW.id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_items_private_ends_shares
    AFTER UPDATE OF visible_to ON public.items
    FOR EACH ROW WHEN (OLD.visible_to IS NULL AND NEW.visible_to IS NOT NULL)
    EXECUTE FUNCTION public.end_shares_of_private_item();
