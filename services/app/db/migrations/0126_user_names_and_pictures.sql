-- Names and profile pictures users choose themselves. Until now everyone's
-- name was derived from their id on every read; it is kept from here on, so
-- it can be changed. The API gives the accounts from before their name when it
-- starts (`identity::users::name_unnamed`), because only its word list knows
-- it. The check leaves those alone until then, and refuses any new row
-- without a name.
ALTER TABLE public.users
    ADD COLUMN name text,
    ADD COLUMN avatar_id uuid UNIQUE REFERENCES public.assets (id),
    ADD CONSTRAINT users_name_check
        CHECK (name IS NOT NULL AND char_length(name) BETWEEN 1 AND 50) NOT VALID;

COMMENT ON COLUMN public.users.name IS 'What other group members see: generated at first, then whatever the user chose. Not unique.';

ALTER TABLE public.assets
    DROP CONSTRAINT assets_purpose_check,
    ADD CONSTRAINT assets_purpose_check
        CHECK (purpose IN ('attachment', 'thumbnail', 'rendition', 'group_avatar', 'user_avatar'));

-- A profile picture is in use like a group's.
CREATE OR REPLACE FUNCTION public.orphaned_assets()
    RETURNS SETOF public.assets
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT a.*
    FROM assets a
    WHERE (a.claimed_at IS NOT NULL OR a.uploaded_at < now() - interval '1 day')
      AND NOT EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM note_attachments WHERE asset_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM users WHERE avatar_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.thumbnail_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.rendition_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM report_attachments WHERE asset_id = a.id)
$$;
