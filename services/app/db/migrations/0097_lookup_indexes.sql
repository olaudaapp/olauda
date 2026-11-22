-- Indexes for lookups that otherwise read the whole table: the groups a user
-- owns (checked before every account deletion, and by its foreign key), a
-- member's own task states, who takes a course (its foreign key cascades when
-- the course goes), and a group's tasks in due order, which the task list
-- reads. The last one covers what the tenant index alone did.
CREATE INDEX idx_groups_owner_id ON public.groups (owner_id);

CREATE INDEX idx_user_item_visibility_user_id ON public.user_item_visibility (user_id);

CREATE INDEX idx_user_courses_course_id ON public.user_courses (course_id);

CREATE INDEX idx_items_tenant_due_date ON public.items (tenant_id, due_date);
DROP INDEX public.idx_items_tenant_id;
