-- What the Home Screen widgets of a native app read with while it is closed.
-- One per native sign-in, as for push_devices.
CREATE TABLE widget_tokens (
    session_id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    renewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX widget_tokens_user ON widget_tokens(user_id);
