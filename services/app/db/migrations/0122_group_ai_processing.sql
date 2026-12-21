-- Whether Google Gemini may process what members add to the group. Without it
-- nothing of the group reaches Gemini: files are stored unscreened and tasks,
-- notes and schedules are filled in by hand. Groups keep it on, as before;
-- each member still allows it for themselves (`preferences.aiProcessing`).
ALTER TABLE public.groups
    ADD COLUMN ai_processing boolean DEFAULT true NOT NULL;
