# The API's database: PostgreSQL 18 + pg_cron

The API's migrations, its database image, its backup image and how the
database maintains itself. The authorization server's database is
`services/auth/db/`. How its stack (`deploy/app-db/`) is deployed is in
[`deploy/README.md`](../../../deploy/README.md).

Database maintenance (expired tokens and invites, expired MFA pendings, and
the retention periods promised in the privacy policy) runs via **pg_cron**
*inside* the database, deliberately decoupled from the application process:
every deploy restarts the server, which would reset in-memory timers, so jobs
with multi-hour intervals would almost never fire there.

## Images

| Image | Source | Contents |
|---|---|---|
| `ghcr.io/jacullmann/olauda-app-db` | `Dockerfile` | `postgres:18` with `postgresql-18-cron`, started with pg_cron (for the `postgres` database) and pg_stat_statements loaded |
| `ghcr.io/jacullmann/olauda-app-db-backup` | `backup/` | `pg_dump` and `pg_restore` of the same major version, rclone and `backup.sh` |

Both are built by `.github/workflows/deploy-app-db.yaml` and tagged with
the commit they were built from (`sha-<commit>`).

## Cleanup jobs

The jobs are scheduled by the API's migrations (`migrations/`), like the
functions they call (`migrations/0089_schedule_cleanup_jobs.sql`), so a new
database gets them on the API's first start. A database without pg_cron, such as
one for local development, gets no jobs.

| Job (`jobname`)                | Function                                 | Deletes                                         |
|--------------------------------|------------------------------------------|-------------------------------------------------|
| `cleanup-refresh-tokens`       | `cleanup_expired_refresh_tokens()`       | expired tokens, revoked ones after 7 days       |
| `cleanup-mfa-pending`          | `cleanup_expired_mfa_pending()`          | expired 2FA setups                              |
| `cleanup-group-invites`        | `cleanup_expired_group_invites()`        | invites 28 days after expiry, use or revocation |
| `cleanup-user-activity`        | `cleanup_old_user_activity()`            | activity log older than 28 days                 |
| `cleanup-security-events`      | `cleanup_old_security_events()`          | security events older than 90 days              |
| `cleanup-unverified-users`     | `cleanup_unverified_users()`             | sign-ups unconfirmed after 2 days               |
| `cleanup-password-resets`      | `cleanup_expired_password_resets()`      | password reset/setup codes after 24 hours       |
| `cleanup-old-items`            | `cleanup_old_items()`                    | tasks 90 days after their due date              |
| `cleanup-old-schedule-subs`    | `cleanup_old_schedule_subs()`            | schedule changes 90 days after their day        |
| `cleanup-system-announcements` | `cleanup_expired_system_announcements()` | platform announcements once they end            |
| `cleanup-decided-reports`      | `cleanup_decided_reports()`              | reports 90 days after they were decided         |
| `record-table-sizes`           | `record_table_sizes()`                   | nothing: records each table's size of the day, keeps 28 days |

- **Change an interval:** a new migration that calls `cron.schedule` with the
  job's name again; it replaces the job's schedule.
- **Change a retention:** a new migration that replaces the function.
- **Pause a job:** `SELECT cron.unschedule('cleanup-old-items');`

Files in Cloudinary are outside the database's reach, so the server cleans
them up itself. Uploads go through the server, which records every file in
`assets` before it uploads it, and deletes recorded files nothing uses anymore
(`orphaned_assets()`): a file that was attached, set as a group picture, or
linked as a document's preview or PDF right after it is let go, an upload
nobody ever used after a day. Files of reported tasks stay until the report
is dealt with (`report_attachments`).

The superadmin overview shows, per job, how many rows it should already have
removed (`background_job_backlog()`), the asset sweep and the backup included;
anything above zero means the job is not running.

## Backups

The backup container dumps the database once a day (`BACKUP_TIME`, UTC) in
Postgres' custom format, encrypts it with rclone's `crypt` before it leaves
the server, and stores it in an S3-compatible bucket. Backups older than
`BACKUP_RETENTION_DAYS` (28) are deleted; the bucket keeps a deleted backup
for another 28 days (see `deploy/README.md`). Each successful backup records a
heartbeat, so the overview shows when backups stop, and lists itself with its
size in `database_backups`, which the superadmins' database page shows next
to the table sizes and the slowest queries (`pg_stat_statements`).

The passphrase (`BACKUP_ENCRYPTION_PASSPHRASE`) is the only way to read a
backup. Keep a copy outside the server, for example in a password manager:
without it, every backup is lost along with the server.

In the backup container, which `olauda compose app-db exec backup sh` opens
on the server:

```bash
olauda-backup now                  # a backup right away
olauda-backup list                 # the stored backups
olauda-backup restore <name>       # replaces the database's content with a backup
```

`restore` overwrites the current data. Stop the app stack first
(`olauda compose app stop`), so nothing writes in between, and start it
again afterwards (`olauda up app`).

## Audit log

`security_events` is the security audit log and is append-only: a trigger
rejects every `UPDATE`, and a `DELETE` of any row younger than
`security_events_retention()` (90 days), so only the cleanup job removes rows.
Removing a younger row by hand, for example for an erasure request, takes a
deliberate `ALTER TABLE security_events DISABLE TRIGGER
security_events_retention_only_delete` as the table owner.

The superadmin log shows `security_events` and `user_activity` as one
timeline through the read-only `event_log` view
(`0075_event_log.sql`); each table keeps its own retention.

## Verification

```sql
-- Scheduled jobs (expect ten cleanup-*, active = true)
SELECT jobid, schedule, command, database, active, jobname FROM cron.job;

-- Run history (status should be 'succeeded', not 'failed')
SELECT jobname, status, return_message, start_time, end_time
FROM cron.job_run_details
ORDER BY start_time DESC LIMIT 20;

-- Rows each job should already have removed (all 0 when healthy)
SELECT * FROM public.background_job_backlog();
```

## Major upgrades (for example 18 to 19)

A new major version cannot read the old one's data directory, so the data
moves through a backup:

1. `olauda-backup now`, then stop the app stack.
2. In `Dockerfile` and `backup/Dockerfile`, bump `FROM postgres:NN` and the
   `postgresql-NN-cron` package.
3. Deploy the app-db stack with a fresh volume (a new `name` for the `data`
   volume in `deploy/app-db/compose.yaml`; `olauda` creates it empty), then
   `olauda-backup restore <name>`.
4. Start the app stack again.
