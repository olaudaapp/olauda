-- These settings were removed from account preferences and always use their
-- default behavior now.
UPDATE public.users
   SET preferences = jsonb_set(
           preferences,
           '{tasks}',
           (preferences -> 'tasks') - 'groupByDueDate' - 'archiveOtherCoursesPastDue'
       )
 WHERE jsonb_typeof(preferences -> 'tasks') = 'object'
   AND ((preferences -> 'tasks') ? 'groupByDueDate'
     OR (preferences -> 'tasks') ? 'archiveOtherCoursesPastDue');

UPDATE public.users
   SET preferences = jsonb_set(
           preferences,
           '{home}',
           (preferences -> 'home') - 'suggestions'
       )
 WHERE jsonb_typeof(preferences -> 'home') = 'object'
   AND (preferences -> 'home') ? 'suggestions';
