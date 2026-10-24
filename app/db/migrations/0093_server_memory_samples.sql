-- The server's memory, sampled by the server itself: Hetzner's metrics have no
-- memory. Rows older than the longest metrics window are deleted by the server
-- (super_admin::memory_sampler), so no pg_cron job is needed.

CREATE TABLE public.server_memory_samples (
    sampled_at timestamptz PRIMARY KEY DEFAULT now(),
    used_bytes bigint NOT NULL CHECK (used_bytes >= 0),
    total_bytes bigint NOT NULL CHECK (total_bytes > 0),
    CHECK (used_bytes <= total_bytes)
);
