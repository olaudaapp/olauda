-- Which app a session of the iOS and Android apps runs in and which version of
-- it, as the app names itself with every token request. Superadmins see it
-- beside the session. Unset for the web, for assistants, and for app versions
-- from before they named themselves.
ALTER TABLE public.refresh_tokens
    ADD COLUMN app_platform text CHECK (app_platform IN ('ios', 'android')),
    ADD COLUMN app_version text;
