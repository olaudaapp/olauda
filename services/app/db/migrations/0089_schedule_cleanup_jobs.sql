-- The cleanup jobs are scheduled by the migrations, like the functions they
-- call, so every database that runs this server gets them without a manual
-- step. `cron.schedule` updates a job of the same name, so a later migration
-- changes a schedule by scheduling it again.
--
-- pg_cron is loaded by the database image (database/Dockerfile). A database
-- without it, such as one for local development, gets no jobs; the superadmin
-- overview then shows their backlog growing.

DO $migration$
BEGIN
    IF current_setting('shared_preload_libraries') NOT LIKE '%pg_cron%'
       OR current_setting('cron.database_name', true) IS DISTINCT FROM current_database()
    THEN
        RAISE NOTICE 'pg_cron is not loaded for this database, so no cleanup jobs are scheduled.';
        RETURN;
    END IF;

    CREATE EXTENSION IF NOT EXISTS pg_cron;

    -- Staggered within each six hours, so no two jobs start together.
    PERFORM cron.schedule('cleanup-refresh-tokens', '0 */6 * * *',
        $job$SELECT public.cleanup_expired_refresh_tokens()$job$);
    PERFORM cron.schedule('cleanup-user-activity', '5 */6 * * *',
        $job$SELECT public.cleanup_old_user_activity()$job$);
    PERFORM cron.schedule('cleanup-password-resets', '10 */6 * * *',
        $job$SELECT public.cleanup_expired_password_resets()$job$);
    PERFORM cron.schedule('cleanup-mfa-pending', '15 */6 * * *',
        $job$SELECT public.cleanup_expired_mfa_pending()$job$);
    PERFORM cron.schedule('cleanup-security-events', '20 */6 * * *',
        $job$SELECT public.cleanup_old_security_events()$job$);
    PERFORM cron.schedule('cleanup-system-announcements', '25 */6 * * *',
        $job$SELECT public.cleanup_expired_system_announcements()$job$);
    PERFORM cron.schedule('cleanup-unverified-users', '35 */6 * * *',
        $job$SELECT public.cleanup_unverified_users()$job$);
    PERFORM cron.schedule('cleanup-old-schedule-subs', '40 */6 * * *',
        $job$SELECT public.cleanup_old_schedule_subs()$job$);
    PERFORM cron.schedule('cleanup-group-invites', '45 */6 * * *',
        $job$SELECT public.cleanup_expired_group_invites()$job$);
    PERFORM cron.schedule('cleanup-old-items', '50 */6 * * *',
        $job$SELECT public.cleanup_old_items()$job$);
END
$migration$;
