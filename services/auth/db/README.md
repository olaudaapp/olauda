# The authorization server's database: PostgreSQL 18 + pg_cron

The authorization server's migrations, its database image and its backup
image. It holds the credentials (password hashes, second factors, passkeys),
so it runs as a database of its own on a network only the authorization
server joins; the API never reaches it. How its stack (`deploy/auth-db/`) is deployed
is in [`deploy/README.md`](../../../deploy/README.md).

| Image | Source | Contents |
|---|---|---|
| `ghcr.io/jacullmann/olauda-auth-db` | `Dockerfile` | `postgres:18` with `postgresql-18-cron`, started with pg_cron (for the `postgres` database) and pg_stat_statements loaded |
| `ghcr.io/jacullmann/olauda-auth-db-backup` | `backup/` | `pg_dump` and `pg_restore` of the same major version, rclone and `backup.sh` |

Both are built by `.github/workflows/deploy-auth-db.yaml`. The image and the
backup are copies of the API's (`services/app/db/`), kept apart so either domain can
change its own; `services/app/db/README.md` describes how backups, restores and major
upgrades work, which applies here with the `auth-db` stack and its `AUTH_*`
variables, and with the auth stack in place of the app stack.

## Cleanup jobs

Scheduled by the migrations (`migrations/0001_init.sql`), so a new database
gets them on the authorization server's first start; a database without
pg_cron, such as one for local development, gets none.

| Job (`jobname`) | Function | Deletes |
|---|---|---|
| `cleanup-auth-state` | `cleanup_expired_auth_state()` | expired sessions, sign-ins, codes, challenges and pending steps |
| `cleanup-security-events` | `cleanup_old_security_events()` | security events older than their retention |
| `record-table-sizes` | `record_table_sizes()` | nothing: records each table's size of the day, keeps 28 days (`migrations/0012_database_stats.sql`) |

`job_backlog()` (`migrations/0002_job_backlog.sql`) counts what each job
should already have removed; the API shows it in the superadmin overview
next to its own jobs.

## Event outbox

`event_outbox` (`migrations/0007_event_outbox.sql`) holds the events of
sessions and sign-in methods until the authorization server hands them to
the event broker, so it is empty in normal operation. `job_backlog()`
reports `auth-event-outbox` as overdue while an event waits longer than five
minutes. See [docs/event-architecture.md](../../../docs/event-architecture.md).
