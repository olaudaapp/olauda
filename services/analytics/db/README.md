# Umami's database: PostgreSQL 18

The database of our Umami instance (`deploy/analytics/`), which counts visits
to the homepage, and its backup image. Umami creates and migrates its schema
itself on every start, so there are no migrations here. How its stack
(`deploy/analytics-db/`) is deployed is in
[`deploy/README.md`](../../../deploy/README.md).

## Images

| Image | Source | Contents |
|---|---|---|
| `ghcr.io/jacullmann/olauda-analytics-db` | `Dockerfile` | `postgres:18` |
| `ghcr.io/jacullmann/olauda-analytics-db-backup` | `backup/` | `pg_dump` and `pg_restore` of the same major version, rclone and `backup.sh` |

Both are built by `.github/workflows/deploy-analytics-db.yaml` and tagged with
the commit they were built from (`sha-<commit>`).

## Backups

The backup container dumps the database once a day (`BACKUP_TIME`, UTC) in
Postgres' custom format, encrypts it with rclone's `crypt` before it leaves
the server, and stores it in an S3-compatible bucket. Backups older than
`BACKUP_RETENTION_DAYS` (28) are deleted.

The passphrase (`BACKUP_ENCRYPTION_PASSPHRASE`) is the only way to read a
backup. Keep a copy outside the server.

In the backup container, which `olauda compose analytics-db exec backup sh`
opens on the server:

```bash
olauda-backup now                  # a backup right away
olauda-backup list                 # the stored backups
olauda-backup restore <name>       # replaces the database's content with a backup
```

`restore` overwrites the current data. Stop Umami first
(`olauda compose analytics stop`) and start it again afterwards
(`olauda up analytics`).

## Major upgrades (for example 18 to 19)

1. `olauda-backup now`, then stop the analytics stack.
2. In `Dockerfile` and `backup/Dockerfile`, bump `FROM postgres:NN`.
3. Deploy the analytics-db stack with a fresh volume (a new `name` for the
   `data` volume in `deploy/analytics-db/compose.yaml` and in
   `deploy/host/olauda`, which creates it empty), then
   `olauda-backup restore <name>`.
4. Start the analytics stack again.
