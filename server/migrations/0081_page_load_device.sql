-- App opens now record the kind of device they came from. Earlier ones get it
-- from the stored user agent, which is cut at 100 characters: on Android that
-- can drop the "Mobile" token, so there phones are assumed unless the agent
-- names a tablet. iPads that present themselves as Macs stay desktops, as the
-- touch screen that tells them apart was never recorded. The 30-day retention
-- removes these guesses soon after this release.
UPDATE public.user_activity
SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('device',
    CASE
        WHEN meta ->> 'userAgent' ~* 'ipad|tablet|kindle|silk/' THEN 'tablet'
        WHEN meta ->> 'userAgent' ~* 'mobile|iphone|ipod|phone|android' THEN 'phone'
        ELSE 'desktop'
    END)
WHERE type = 'page:load'
  AND NOT COALESCE(meta ? 'device', false);
