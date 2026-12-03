-- Support Spanish, French and Turkish alongside German and English for
-- account emails.

ALTER TABLE public.accounts DROP CONSTRAINT accounts_language_check;
ALTER TABLE public.accounts ADD CONSTRAINT accounts_language_check
    CHECK (language IN ('de', 'en', 'es', 'fr', 'tr'));
