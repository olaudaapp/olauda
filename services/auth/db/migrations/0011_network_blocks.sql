-- Networks superadmins blocked from signing in and up, such as one a
-- credential stuffing attack comes from. A block holds for a while or until
-- it is lifted; one that has ended no longer applies and is deleted the next
-- time the blocks change.
CREATE TABLE public.network_blocks (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    network cidr NOT NULL UNIQUE,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    -- The superadmin who blocked it. No foreign key, like the security log:
    -- the block outlives the account.
    created_by uuid,
    CONSTRAINT network_blocks_expiry_check CHECK (expires_at IS NULL OR expires_at > created_at)
);

