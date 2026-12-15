-- A change to one lesson in one week names that lesson, so its notification
-- can say what became of it. The lesson is read when delivering: a later edit,
-- or a deleted change, is reported as the lesson stands then. A lesson that
-- left the timetable falls back to the general notice.
ALTER TABLE push_deliveries
    ADD COLUMN lesson_id uuid REFERENCES schedules(id) ON DELETE SET NULL,
    ADD COLUMN week_start date,
    ADD CONSTRAINT push_lesson_week CHECK (lesson_id IS NULL OR week_start IS NOT NULL);
CREATE INDEX push_lesson ON push_deliveries(lesson_id);
