-- Office documents are shown as PDFs the server converts them to
-- (src/assets/conversion.rs), instead of through an external viewer. The PDF
-- is an asset of its own, derived from its document like the preview image.

ALTER TABLE public.assets
    DROP CONSTRAINT assets_purpose_check,
    ADD CONSTRAINT assets_purpose_check
        CHECK (purpose IN ('attachment', 'thumbnail', 'rendition', 'group_avatar')),
    ADD COLUMN rendition_id uuid REFERENCES public.assets (id),
    -- Conversions that failed are retried a few times, each after a pause;
    -- the last attempt also marks a conversion in progress.
    ADD COLUMN rendition_attempts smallint NOT NULL DEFAULT 0,
    ADD COLUMN rendition_attempted_at timestamp with time zone;

CREATE INDEX idx_assets_rendition_id ON public.assets (rendition_id) WHERE rendition_id IS NOT NULL;

-- The conversion worker looks for documents without a PDF, newest first.
CREATE INDEX idx_assets_awaiting_rendition ON public.assets (uploaded_at DESC)
    WHERE purpose = 'attachment' AND resource_type = 'raw' AND rendition_id IS NULL;

-- A PDF is freed once its document is gone, like a thumbnail.
CREATE OR REPLACE FUNCTION public.orphaned_assets()
    RETURNS SETOF public.assets
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT a.*
    FROM assets a
    WHERE a.uploaded_at < now() - interval '1 day'
      AND NOT EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.thumbnail_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.rendition_id = a.id)
$$;
