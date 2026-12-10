FROM postgres:18

RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-18-cron \
    && rm -rf /var/lib/apt/lists/*

# pg_cron runs the cleanup jobs inside the database. It has to be loaded at
# start and runs its jobs in the database the API uses; the API's migrations
# schedule them (migrations/0089_schedule_cleanup_jobs.sql).
# pg_stat_statements records how long each query takes, for the superadmins'
# database page (migrations/0112_database_stats.sql); it too only works when
# loaded at start.
CMD ["postgres", "-c", "shared_preload_libraries=pg_cron,pg_stat_statements", "-c", "cron.database_name=postgres"]
