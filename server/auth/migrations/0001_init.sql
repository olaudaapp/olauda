-- The authorization server's database: identities, credentials and the
-- sessions issued for them. Everything else about a user lives in the API's
-- database under the same id (the tokens' `sub`).

CREATE FUNCTION public.update_updated_at()
    RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TABLE public.accounts (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    email text NOT NULL UNIQUE,
    password_hash text,
    mfa_enabled boolean DEFAULT false NOT NULL,
    mfa_secret jsonb,
    mfa_failed_attempts integer DEFAULT 0 NOT NULL CHECK (mfa_failed_attempts >= 0),
    mfa_locked_until timestamp with time zone,
    mfa_last_used_step bigint,
    reauth_failed_attempts integer DEFAULT 0 NOT NULL CHECK (reauth_failed_attempts >= 0),
    reauth_locked_until timestamp with time zone,
    password_failed_attempts integer DEFAULT 0 NOT NULL CHECK (password_failed_attempts >= 0),
    password_locked_until timestamp with time zone,
    -- The language of the emails the account gets; the API keeps it in step
    -- with the user's preferences.
    language text DEFAULT 'de' NOT NULL CHECK (language IN ('de', 'en')),
    -- Set while a superadmin bans the user in the API: the account can
    -- neither sign in nor refresh.
    suspended boolean DEFAULT false NOT NULL,
    -- The preferences chosen at sign-up, which the API copies when it first
    -- sees the account.
    sign_up_preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_accounts_created_at ON public.accounts (created_at);

CREATE TRIGGER trg_accounts_updated_at
    BEFORE UPDATE ON public.accounts
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TABLE public.oauth_accounts (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    provider text NOT NULL,
    provider_user_id text NOT NULL,
    provider_email text NOT NULL,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT oauth_accounts_provider_provider_user_id_key UNIQUE (provider, provider_user_id),
    CONSTRAINT oauth_accounts_user_id_provider_key UNIQUE (user_id, provider)
);

CREATE TABLE public.passkeys (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    credential_id bytea NOT NULL UNIQUE,
    credential jsonb NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    CONSTRAINT passkeys_name_length CHECK (char_length(name) BETWEEN 1 AND 64)
);

CREATE INDEX idx_passkeys_user_id ON public.passkeys (user_id, created_at);

CREATE TABLE public.passkey_challenges (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    state jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    user_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE
);

CREATE INDEX idx_passkey_challenges_expires_at ON public.passkey_challenges (expires_at);

CREATE TABLE public.passkey_registrations (
    user_id uuid PRIMARY KEY REFERENCES public.accounts (id) ON DELETE CASCADE,
    state jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.mfa_pending_secrets (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL UNIQUE REFERENCES public.accounts (id) ON DELETE CASCADE,
    encrypted_secret jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_mfa_pending_expires ON public.mfa_pending_secrets (expires_at);

CREATE TABLE public.mfa_recovery_codes (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    code_hash bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    used_at timestamp with time zone,
    CONSTRAINT mfa_recovery_codes_user_code_key UNIQUE (user_id, code_hash)
);

CREATE TABLE public.password_resets (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    email text NOT NULL,
    code text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    attempts integer DEFAULT 0 NOT NULL
);

CREATE INDEX idx_password_resets_email_created_at ON public.password_resets (email, created_at DESC);

-- Sign-ups waiting for their emailed code; the account is created only once
-- the code is entered.
CREATE TABLE public.verifications (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    email text NOT NULL,
    code text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    password_hash text NOT NULL,
    preferences jsonb NOT NULL,
    attempts integer DEFAULT 0 NOT NULL
);

CREATE INDEX idx_verifications_email ON public.verifications (email);

-- A browser's sign-in at the authorization server. It lets /authorize issue
-- codes without asking again until it ends; the sessions of the clients
-- (refresh token families) outlive it.
CREATE TABLE public.browser_sessions (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    token_hash text NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    authenticated_at timestamp with time zone NOT NULL,
    -- How the user signed in (RFC 8176 `amr` values).
    methods text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE INDEX idx_browser_sessions_user_id ON public.browser_sessions (user_id);
CREATE INDEX idx_browser_sessions_expires_at ON public.browser_sessions (expires_at);

-- An authorization request waiting for the user to sign in at the login UI.
CREATE TABLE public.authorization_requests (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    client_id text NOT NULL,
    redirect_uri text NOT NULL,
    scope text NOT NULL,
    state text,
    nonce text,
    code_challenge text NOT NULL,
    -- The user signs in for this request even if the browser is signed in
    -- (`prompt=login`, or a `max_age` the browser's sign-in exceeds).
    prompt_login boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE INDEX idx_authorization_requests_expires_at ON public.authorization_requests (expires_at);

-- Authorization codes, stored hashed and redeemable once. A code presented
-- again revokes the session it was redeemed for (RFC 6749 section 4.1.2).
CREATE TABLE public.authorization_codes (
    code_hash text PRIMARY KEY,
    client_id text NOT NULL,
    redirect_uri text NOT NULL,
    scope text NOT NULL,
    nonce text,
    code_challenge text NOT NULL,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    authenticated_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    redeemed_at timestamp with time zone,
    -- The session the redemption started, revoked if the code comes back.
    family_id uuid
);

CREATE INDEX idx_authorization_codes_expires_at ON public.authorization_codes (expires_at);

CREATE TABLE public.refresh_tokens (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    client_id text NOT NULL,
    token_hash text NOT NULL UNIQUE,
    family_id uuid NOT NULL,
    parent_id uuid REFERENCES public.refresh_tokens (id) ON DELETE SET NULL,
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    revoked_reason text CHECK (revoked_reason IN (
        'logout', 'logout_all', 'reuse_detected', 'password_change', 'admin_revoke',
        'account_deleted', 'mfa_change', 'session_limit', 'session_revoked', 'code_reuse'
    )),
    user_agent text,
    ip_address inet,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL,
    authenticated_at timestamp with time zone NOT NULL
);

COMMENT ON TABLE public.refresh_tokens IS 'Opaque refresh tokens with rotation + reuse detection (RFC 9700).';
COMMENT ON COLUMN public.refresh_tokens.token_hash IS 'SHA-256 hex digest of the raw token string.';
COMMENT ON COLUMN public.refresh_tokens.family_id IS 'Shared by all rotated descendants of one session; the tokens'' `sid`.';

CREATE INDEX idx_refresh_tokens_expires_at ON public.refresh_tokens (expires_at);
CREATE INDEX idx_refresh_tokens_family_id ON public.refresh_tokens (family_id);
CREATE INDEX idx_refresh_tokens_user_id ON public.refresh_tokens (user_id);

-- Client assertions seen at the token endpoint, kept until they expire, so a
-- captured assertion cannot be replayed (RFC 7523 section 3).
CREATE TABLE public.client_assertions (
    jti uuid PRIMARY KEY,
    client_id text NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE INDEX idx_client_assertions_expires_at ON public.client_assertions (expires_at);

-- A confirmation with Google that still owes the second factor, entered in
-- the app and passed on by the API.
CREATE TABLE public.reauth_pending (
    family_id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    expires_at timestamp with time zone NOT NULL
);

-- Mirrors the platform switches superadmins set in the API.
CREATE TABLE public.access_controls (
    id boolean DEFAULT true NOT NULL PRIMARY KEY,
    registration_paused boolean DEFAULT false NOT NULL,
    shutdown boolean DEFAULT false NOT NULL,
    CONSTRAINT access_controls_single_row CHECK (id)
);

INSERT INTO public.access_controls DEFAULT VALUES;

CREATE TABLE public.worker_heartbeats (
    worker text PRIMARY KEY,
    succeeded_at timestamp with time zone NOT NULL
);

-- The audit trail of sign-ins and of changes to how accounts are secured.
CREATE FUNCTION public.security_events_retention()
    RETURNS interval
    LANGUAGE sql
    IMMUTABLE
AS $$ SELECT interval '90 days' $$;

CREATE TABLE public.security_events (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type character varying(100) NOT NULL,
    outcome character varying(50) NOT NULL CHECK (outcome IN ('success', 'failure')),
    ip_address inet,
    user_agent text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    actor_id uuid
);

COMMENT ON COLUMN public.security_events.user_id IS 'The account the event is about, if known. No foreign key: the trail outlives the account.';
COMMENT ON COLUMN public.security_events.actor_id IS 'The account that caused the event; NULL for requests without a session.';

CREATE INDEX idx_security_events_actor_created ON public.security_events (actor_id, created_at DESC) WHERE actor_id IS NOT NULL;
CREATE INDEX idx_security_events_created_id ON public.security_events (created_at, id);
CREATE INDEX idx_security_events_ip_address ON public.security_events (ip_address);
CREATE INDEX idx_security_events_type_outcome_created ON public.security_events (event_type, outcome, created_at DESC);
CREATE INDEX idx_security_events_user_created ON public.security_events (user_id, created_at DESC) WHERE user_id IS NOT NULL;

CREATE FUNCTION public.reject_security_event_change()
    RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'security_events is append-only; rows are removed only once their retention has ended'
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER security_events_append_only
    BEFORE UPDATE ON public.security_events
    FOR EACH STATEMENT EXECUTE FUNCTION public.reject_security_event_change();

CREATE TRIGGER security_events_retention_only_delete
    BEFORE DELETE ON public.security_events
    FOR EACH ROW
    WHEN (OLD.created_at >= now() - public.security_events_retention())
    EXECUTE FUNCTION public.reject_security_event_change();

-- Cleanup of what expired. Every function returns how much it deleted.
CREATE FUNCTION public.cleanup_expired_auth_state()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted integer := 0;
    count integer;
BEGIN
    DELETE FROM refresh_tokens
    WHERE expires_at < now() OR revoked_at < now() - interval '7 days';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM browser_sessions WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM authorization_requests WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    -- Redeemed codes are kept a little longer, so a replay is still
    -- recognized as one.
    DELETE FROM authorization_codes WHERE expires_at < now() - interval '1 hour';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM client_assertions WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM reauth_pending WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM password_resets WHERE created_at < now() - interval '1 day';
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM mfa_pending_secrets WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_challenges WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM passkey_registrations WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    DELETE FROM verifications WHERE expires_at < now();
    GET DIAGNOSTICS count = ROW_COUNT; deleted := deleted + count;

    RETURN deleted;
END;
$$;

CREATE FUNCTION public.cleanup_old_security_events()
    RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM security_events WHERE created_at < now() - security_events_retention();
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- pg_cron is loaded by the database image (database/Dockerfile). A database
-- without it, such as one for local development, gets no jobs.
DO $migration$
BEGIN
    IF current_setting('shared_preload_libraries') NOT LIKE '%pg_cron%'
       OR current_setting('cron.database_name', true) IS DISTINCT FROM current_database()
    THEN
        RAISE NOTICE 'pg_cron is not loaded for this database, so no cleanup jobs are scheduled.';
        RETURN;
    END IF;

    CREATE EXTENSION IF NOT EXISTS pg_cron;

    PERFORM cron.schedule('cleanup-auth-state', '0 * * * *',
        $job$SELECT public.cleanup_expired_auth_state()$job$);
    PERFORM cron.schedule('cleanup-security-events', '20 */6 * * *',
        $job$SELECT public.cleanup_old_security_events()$job$);
END
$migration$;
