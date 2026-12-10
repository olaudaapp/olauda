-- Sign in with Apple next to Google: an Apple ID links like a Google
-- account (`oauth_accounts.provider = 'apple'`), and linking one is an
-- account action of its own.
ALTER TABLE public.account_actions
    DROP CONSTRAINT account_actions_action_check,
    ADD CONSTRAINT account_actions_action_check CHECK (action IN (
        'confirm', 'password', 'two-factor', 'recovery-codes', 'passkey', 'google', 'apple'
    )),
    -- The provider that confirmed the user while the second factor is due,
    -- so the confirmation is recorded as theirs.
    ADD COLUMN second_factor_due_after text
        CHECK (second_factor_due_after IN ('google', 'apple'));
