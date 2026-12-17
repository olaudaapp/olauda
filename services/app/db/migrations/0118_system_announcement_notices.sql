-- A system announcement appears at `starts_at` and disappears at `ends_at`
-- without anyone changing it, so no write announces either moment. The API's
-- notice worker (system_announcements::notices) publishes a live update when
-- `notice_due_at` has passed and moves it on to the next moment: from the start
-- to the end, from the end to nothing.

ALTER TABLE system_announcements ADD COLUMN notice_due_at timestamp with time zone;

UPDATE system_announcements
SET notice_due_at = CASE
    WHEN starts_at > now() THEN starts_at
    WHEN ends_at > now() THEN ends_at
END;

CREATE INDEX system_announcements_notice_due
    ON system_announcements (notice_due_at) WHERE notice_due_at IS NOT NULL;

-- A trigger, so every path that sets the times schedules their notices. The
-- worker's own update only touches `notice_due_at` and passes untouched.
CREATE FUNCTION public.schedule_system_announcement_notice()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
AS $$
BEGIN
    NEW.notice_due_at := CASE
        WHEN NEW.starts_at > now() THEN NEW.starts_at
        WHEN NEW.ends_at > now() THEN NEW.ends_at
    END;
    RETURN NEW;
END;
$$;

CREATE TRIGGER system_announcements_schedule_notice
    BEFORE INSERT OR UPDATE OF starts_at, ends_at ON system_announcements
    FOR EACH ROW EXECUTE FUNCTION public.schedule_system_announcement_notice();
