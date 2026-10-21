-- A stored file is used at most once and deleted as soon as nothing uses it
-- anymore (src/assets/sweep.rs). Only an upload that was never used waits out
-- a grace period, so its uploader can still attach it.

ALTER TABLE public.assets
    -- When the file was first put to use: attached, set as a group picture,
    -- or linked to its document as preview or PDF. A used file cannot be
    -- claimed again.
    ADD COLUMN claimed_at timestamp with time zone,
    -- The pages of a PDF, which clients show one image each.
    ADD COLUMN page_count integer CHECK (page_count > 0),
    -- The last conversion attempt of an office document failed; it is shown
    -- for download only.
    ADD COLUMN rendition_failed_at timestamp with time zone;

-- Documents whose conversion gave up are no longer waiting for one.
DROP INDEX public.idx_assets_awaiting_rendition;
CREATE INDEX idx_assets_awaiting_rendition ON public.assets (uploaded_at DESC)
    WHERE purpose = 'attachment' AND resource_type = 'raw'
      AND rendition_id IS NULL AND rendition_failed_at IS NULL;

UPDATE public.assets SET rendition_failed_at = rendition_attempted_at
WHERE purpose = 'attachment' AND resource_type = 'raw'
  AND rendition_id IS NULL AND rendition_attempts >= 3;

UPDATE public.assets a
SET claimed_at = a.uploaded_at
WHERE EXISTS (SELECT 1 FROM public.item_attachments WHERE asset_id = a.id)
   OR EXISTS (SELECT 1 FROM public.groups WHERE avatar_id = a.id)
   OR EXISTS (SELECT 1 FROM public.assets document WHERE document.thumbnail_id = a.id)
   OR EXISTS (SELECT 1 FROM public.assets document WHERE document.rendition_id = a.id);

-- The files of a reported task stay until the report is dealt with, so the
-- superadmins still see them after the task is deleted.
CREATE TABLE public.report_attachments (
    report_id uuid NOT NULL REFERENCES public.reports (id) ON DELETE CASCADE,
    asset_id uuid NOT NULL REFERENCES public.assets (id),
    position smallint NOT NULL,
    PRIMARY KEY (report_id, asset_id)
);

CREATE INDEX idx_report_attachments_asset_id ON public.report_attachments (asset_id);

INSERT INTO public.report_attachments (report_id, asset_id, position)
SELECT r.id, a.id, (file.position - 1)::smallint
FROM public.reports r
CROSS JOIN LATERAL jsonb_array_elements(
    CASE jsonb_typeof(r.details -> 'itemAttachments')
        WHEN 'array' THEN r.details -> 'itemAttachments'
        ELSE '[]'::jsonb
    END
) WITH ORDINALITY AS file(value, position)
JOIN public.assets a ON a.public_id = file.value ->> 'publicId'
ON CONFLICT DO NOTHING;

UPDATE public.reports SET details = details - 'itemAttachments'
WHERE details ? 'itemAttachments';

-- Files nothing uses. A used file is gone at once; an upload nobody used gets
-- twice its claim window, so the sweep never deletes one being attached.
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
      AND NOT EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.thumbnail_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.rendition_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM report_attachments WHERE asset_id = a.id)
$$;

-- The permission covers every kind of file, not only images.
UPDATE public.groups
SET permissions = (permissions - 'upload_images')
    || jsonb_build_object('attach_files', permissions -> 'upload_images')
WHERE permissions ? 'upload_images';
