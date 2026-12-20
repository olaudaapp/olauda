-- The oldest version of the iOS and of the Android app the API still serves,
-- set by superadmins once a newer one is live in the store. Empty serves
-- every version, so no app is ever turned away by the calendar alone. They
-- live beside the other platform switches, in the single row every request
-- reads. Versions are numbered `YYYY.MMDD.N`
-- (services/app/server/src/common/app_version.rs).
ALTER TABLE public.access_controls
    ADD COLUMN min_ios_version text
        CONSTRAINT access_controls_min_ios_version_format
        CHECK (min_ios_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
    ADD COLUMN min_android_version text
        CONSTRAINT access_controls_min_android_version_format
        CHECK (min_android_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$');
