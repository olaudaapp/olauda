-- Indexes for what cleanup_expired_auth_state() and job_backlog() look for,
-- which they otherwise find by reading the whole table: revoked tokens kept a
-- week for reuse detection, and expired sign-ups and email codes.
CREATE INDEX idx_refresh_tokens_revoked_at ON public.refresh_tokens (revoked_at)
    WHERE revoked_at IS NOT NULL;

CREATE INDEX idx_verifications_expires_at ON public.verifications (expires_at);

CREATE INDEX idx_password_resets_created_at ON public.password_resets (created_at);
