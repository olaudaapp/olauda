-- App opens now record their browser as well. Earlier ones get it from the
-- stored user agent, which is cut at 100 characters, so the tokens that come
-- late in it are often gone: Edge, Opera and Samsung Internet then count as
-- Chrome, and Chrome or Firefox on iOS as Safari, which every WebKit 605 agent
-- without a Chrome token is taken for. The 30-day retention removes these
-- guesses soon after this release.
UPDATE public.user_activity
SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('browser',
    CASE
        WHEN meta ->> 'userAgent' ~* 'edg/|edga/|edgios/' THEN 'edge'
        WHEN meta ->> 'userAgent' ~* 'samsungbrowser/' THEN 'samsung_internet'
        WHEN meta ->> 'userAgent' ~* 'opr/|opera|opios/' THEN 'opera'
        WHEN meta ->> 'userAgent' ~* 'firefox/|fxios/' THEN 'firefox'
        WHEN meta ->> 'userAgent' ~* 'chrome/|crios/|chromium/' THEN 'chrome'
        WHEN meta ->> 'userAgent' ~* 'safari/|applewebkit/605' THEN 'safari'
        ELSE 'other'
    END)
WHERE type = 'page:load'
  AND NOT COALESCE(meta ? 'browser', false);
