-- Records every member who has edited a task, so task info shows everyone
-- who changed it alongside the original creator.
CREATE TABLE public.item_editors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id uuid NOT NULL REFERENCES public.items (id) ON DELETE CASCADE,
    user_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
    edited_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (item_id, user_id)
);

CREATE INDEX idx_item_editors_item_id ON public.item_editors (item_id, edited_at DESC);
CREATE INDEX idx_item_editors_user_id ON public.item_editors (user_id);
