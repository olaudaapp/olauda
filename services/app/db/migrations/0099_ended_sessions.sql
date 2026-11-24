-- Sessions the authorization server announced as ended, kept for as long as
-- an access token issued in one can still be valid. The API never asks the
-- authorization server about a token, so an AI assistant disconnected in the
-- settings would otherwise keep its access until its token expires; the MCP
-- endpoint refuses tokens of the sessions listed here instead. Rows prune
-- themselves when new ones arrive (identity::auth_events).
CREATE TABLE public.ended_sessions (
    session_id uuid PRIMARY KEY,
    ended_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_ended_sessions_ended_at ON public.ended_sessions (ended_at);
