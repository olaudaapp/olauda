-- Notes no longer have a topic. It was a second name beside the title that
-- everyone spelt another way, and a course's notes are found by searching their
-- text. What a topic said that its note does not say anywhere else goes to the
-- start of the text, so nothing anyone wrote is lost.

-- An author did not edit the note, so it must not say so.
ALTER TABLE public.notes DISABLE TRIGGER trg_notes_updated_at;

UPDATE public.notes
SET content = CASE WHEN content = '' THEN topic ELSE topic || E'\n\n' || content END
WHERE topic ~ '[^[:punct:][:space:]]'
  AND position(lower(topic) IN lower(title || E'\n' || content)) = 0
  -- The API takes no longer text, so its author could no longer save the note.
  AND char_length(topic) + 2 + char_length(content) <= 10000;

ALTER TABLE public.notes ENABLE TRIGGER trg_notes_updated_at;

ALTER TABLE public.notes DROP COLUMN topic;
