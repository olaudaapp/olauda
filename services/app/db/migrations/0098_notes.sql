-- Notes are the group's shared record of what happened in class: what was
-- covered, the board, a summary to study from. Unlike tasks they have no due
-- date and are never checked off or cleaned up; they stay until someone
-- deletes them or the group goes.
CREATE TABLE public.notes (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    subject_id uuid,
    course_id uuid,
    -- A subject typed in by hand, or the name a deleted subject left behind.
    custom_subject text,
    -- A unit or chapter within the course, such as "Analysis", that notes of
    -- the same course are gathered under.
    topic text,
    title text NOT NULL,
    content text NOT NULL DEFAULT '',
    -- The lesson the note was taken in. A lesson recurs every week, so the
    -- date says which of its occurrences; it stays when the lesson leaves
    -- the schedule.
    lesson_id uuid,
    lesson_date date,
    created_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT notes_subject_xor_custom_check
        CHECK ((subject_id IS NULL) <> (custom_subject IS NULL)),
    CONSTRAINT notes_course_needs_subject_check
        CHECK (course_id IS NULL OR subject_id IS NOT NULL),
    CONSTRAINT notes_lesson_needs_date_check
        CHECK (lesson_id IS NULL OR lesson_date IS NOT NULL),
    -- Like a task's, a note's subject is handed down as a custom name before
    -- the subject is deleted (see GroupAdminService::delete_subject), and a
    -- deleted course turns its notes into notes for the whole subject.
    CONSTRAINT notes_subject_tenant_fkey
        FOREIGN KEY (subject_id, tenant_id) REFERENCES public.subjects (id, tenant_id),
    CONSTRAINT notes_course_subject_fkey
        FOREIGN KEY (course_id, subject_id) REFERENCES public.courses (id, subject_id)
        ON DELETE SET NULL (course_id)
);

-- The composite key lets the database guarantee that a note's lesson is one
-- of its own group's.
ALTER TABLE public.schedules
    ADD CONSTRAINT schedules_id_tenant_id_key UNIQUE (id, tenant_id);

ALTER TABLE public.notes
    ADD CONSTRAINT notes_lesson_tenant_fkey
        FOREIGN KEY (lesson_id, tenant_id) REFERENCES public.schedules (id, tenant_id)
        ON DELETE SET NULL (lesson_id);

CREATE INDEX idx_notes_tenant_created_at ON public.notes (tenant_id, created_at);
CREATE INDEX idx_notes_subject_id ON public.notes (subject_id);
CREATE INDEX idx_notes_course_id ON public.notes (course_id);
CREATE INDEX idx_notes_lesson ON public.notes (lesson_id, lesson_date);
CREATE INDEX idx_notes_created_by ON public.notes (created_by);

CREATE TRIGGER trg_notes_updated_at
    BEFORE UPDATE ON public.notes
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Files of notes, like those of tasks: each links a note to an upload the
-- attaching member made themselves.
CREATE TABLE public.note_attachments (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    note_id uuid NOT NULL REFERENCES public.notes (id) ON DELETE CASCADE,
    asset_id uuid NOT NULL UNIQUE REFERENCES public.assets (id),
    created_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_note_attachments_note_id ON public.note_attachments (note_id, created_at);
CREATE INDEX idx_note_attachments_created_by ON public.note_attachments (created_by);

-- A file attached to a note is in use like one attached to a task.
CREATE OR REPLACE FUNCTION public.orphaned_assets()
    RETURNS SETOF public.assets
    LANGUAGE sql
    STABLE
    SET search_path TO 'public'
AS $$
    SELECT a.*
    FROM assets a
    WHERE (a.claimed_at IS NOT NULL OR a.uploaded_at < now() - interval '1 day')
      AND NOT EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM note_attachments WHERE asset_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM groups WHERE avatar_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.thumbnail_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM assets document WHERE document.rendition_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM report_attachments WHERE asset_id = a.id)
$$;

-- Creating notes is a permission of its own. Groups that limited creating
-- tasks start with the same limit for notes, so no group widens who may add
-- content by this release alone.
UPDATE public.groups
SET permissions = permissions || jsonb_build_object('create_notes', permissions -> 'create_items')
WHERE permissions ? 'create_items'
  AND NOT permissions ? 'create_notes';

-- Notes can be reported like tasks; the report keeps a snapshot of the note.
ALTER TABLE public.reports DROP CONSTRAINT reports_report_type_check;
ALTER TABLE public.reports
    ADD CONSTRAINT reports_report_type_check
        CHECK ((report_type = ANY (ARRAY['task'::text, 'message'::text, 'note'::text])));
