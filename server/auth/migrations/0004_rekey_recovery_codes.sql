-- Recovery codes are keyed with AUTH_KEY_PEPPER from now on instead of the
-- API's former pepper, so no stored code would match anymore. They are
-- removed rather than left to fail; two-factor authentication itself stays
-- on, and users create new codes in their security settings.
DELETE FROM public.mfa_recovery_codes;
