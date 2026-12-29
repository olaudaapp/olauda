# The API's database

PostgreSQL 18 with pg_cron. The API runs the migrations in `migrations/` when it starts. Backups, restoring and upgrades: [deploy/README.md](../../../deploy/README.md#backups).

## Cleanup jobs

pg_cron deletes old data inside the database, so a restart of the API never skips a run. The migrations schedule the jobs; a local database without pg_cron has none.

| Job | Deletes |
|---|---|
| `cleanup-web-sessions` | expired web sessions |
| `cleanup-deleted-accounts` | markers of deleted accounts after 1 hour |
| `cleanup-group-invites` | invites 28 days after they expired, were used or revoked |
| `cleanup-share-links` | links to shared tasks and notes, and requests to join, once they expire |
| `cleanup-user-activity` | activity log after 28 days |
| `cleanup-security-events` | security events after 90 days |
| `cleanup-old-items` | tasks after their due date, by default after a year, or two in an Abitur group (`groups.kept_days`) |
| `cleanup-old-schedule-subs` | schedule changes just as long after their day |
| `cleanup-old-homework-lessons` | homework records 365 days after the lesson |
| `cleanup-recap-days` | days caught up on with the recap after 15 days |
| `cleanup-system-announcements` | platform announcements once they end |
| `cleanup-decided-reports` | reports 90 days after the decision |
| `record-table-sizes` | nothing, it records table sizes once a day |

These periods are promised in the privacy policy. To change one, replace the job's function in a new migration. To change when a job runs, call `cron.schedule` with its name again.

The API deletes unused files in Cloudinary itself.

## Check the jobs

The superadmin overview shows what each job has left undone. In SQL:

```sql
SELECT * FROM public.background_job_backlog();   -- all 0 when healthy

SELECT jobname, status, return_message, start_time
FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
```

## Audit log

Rows in `security_events` can't be changed, or deleted before 90 days have passed. To delete one earlier, for example for an erasure request, disable the trigger `security_events_retention_only_delete` as the table owner, and enable it again afterwards.
