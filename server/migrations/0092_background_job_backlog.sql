-- The backlog covers the asset sweep and the backup as well as the cleanups,
-- so the function takes the name of what it counts. The body stays as it was.
ALTER FUNCTION public.cleanup_job_backlog() RENAME TO background_job_backlog;
