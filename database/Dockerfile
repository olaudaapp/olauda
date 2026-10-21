FROM postgres:18

RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-18-cron \
    && rm -rf /var/lib/apt/lists/*

# pg_cron runs the cleanup jobs inside the database. It has to be loaded at
# start and runs its jobs in the database the server uses; the server's
# migrations schedule them (server/migrations/0089_schedule_cleanup_jobs.sql).
CMD ["postgres", "-c", "shared_preload_libraries=pg_cron", "-c", "cron.database_name=postgres"]
