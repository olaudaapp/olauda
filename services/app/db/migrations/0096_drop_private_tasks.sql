-- Private tasks are gone: the list itself, its entries in the activity log and
-- the dismissed hint on its page, which the closed preference types no longer
-- read.
DROP TABLE public.encrypted_todos;

DELETE FROM public.user_activity WHERE type LIKE 'todo:%';

UPDATE public.users
SET preferences = jsonb_set(
        preferences,
        '{dismissedNotices}',
        (preferences -> 'dismissedNotices') - 'privateTasks'
    )
WHERE preferences -> 'dismissedNotices' ? 'privateTasks';
