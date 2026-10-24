-- Signing in with Apple, next to Google.

-- Apple hands out a refresh token with every link, and asks for it to be
-- revoked when the link or the account ends. It is kept sealed, under the
-- Apple identity it belongs to; Google's links have none.
ALTER TABLE public.oauth_accounts ADD COLUMN encrypted_refresh_token jsonb;

-- Linking an Apple Account is an account action like linking Google.
ALTER TABLE public.account_actions DROP CONSTRAINT account_actions_action_check;
ALTER TABLE public.account_actions ADD CONSTRAINT account_actions_action_check CHECK (action IN (
    'confirm', 'password', 'two-factor', 'recovery-codes', 'passkey', 'google', 'apple'
));

-- Which provider confirmed the user while the second factor is due, so the
-- confirmation is logged as what it was. Until now, only Google could.
ALTER TABLE public.account_actions
    ADD COLUMN second_factor_provider text CHECK (second_factor_provider IN ('google', 'apple'));
UPDATE public.account_actions SET second_factor_provider = 'google'
WHERE second_factor_due_until IS NOT NULL;
ALTER TABLE public.account_actions ADD CONSTRAINT account_actions_second_factor_due CHECK (
    (second_factor_provider IS NULL) = (second_factor_due_until IS NULL)
);
