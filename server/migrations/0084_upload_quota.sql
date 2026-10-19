-- Uploads count against a quota per member (src/assets/quota.rs), which needs
-- the size of every file. Files stored before this migration stay unknown;
-- the quota only looks at the last day, so none of them would count anyway.
ALTER TABLE public.assets
    ADD COLUMN byte_size bigint CHECK (byte_size >= 0);

-- The quota reads one member's uploads of the last day. The new index also
-- serves every lookup by uploader alone, which the old one did.
CREATE INDEX idx_assets_uploaded_by_uploaded_at ON public.assets (uploaded_by, uploaded_at);
DROP INDEX public.idx_assets_uploaded_by;
