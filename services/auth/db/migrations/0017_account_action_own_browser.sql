-- The link of an account action opens in any browser, so its owner could send
-- it to somebody else, whose Google account, passkey or address would then
-- open the owner's account. An action therefore remembers whether its browser
-- is the owner's own: the session was signed in there, or the user confirmed
-- who they are there.
--
-- An ended action stays until it expires, so that the next one in the same
-- browser needs no second confirmation.
ALTER TABLE public.account_actions
    ADD COLUMN own_browser boolean DEFAULT false NOT NULL,
    ADD COLUMN ended_at timestamp with time zone;
