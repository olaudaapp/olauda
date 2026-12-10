#!/usr/bin/env bash
# Backs up the database to S3-compatible storage, encrypted before it leaves
# the server, since a dump holds every account and its data.
#
#   olauda-backup schedule        one backup a day at BACKUP_TIME (UTC)
#   olauda-backup now             one backup right away
#   olauda-backup list            the stored backups
#   olauda-backup restore <name>  replaces the database's content with a backup
set -euo pipefail

: "${DATABASE_URL:?}"
: "${BACKUP_S3_ENDPOINT:?}"
: "${BACKUP_S3_BUCKET:?}"
: "${BACKUP_S3_ACCESS_KEY_ID:?}"
: "${BACKUP_S3_SECRET_ACCESS_KEY:?}"
: "${BACKUP_ENCRYPTION_PASSPHRASE:?}"
# rclone's name for the storage provider, such as Cloudflare, Hetzner or AWS.
BACKUP_S3_PROVIDER="${BACKUP_S3_PROVIDER:-Other}"
BACKUP_S3_REGION="${BACKUP_S3_REGION:-auto}"
BACKUP_S3_PREFIX="${BACKUP_S3_PREFIX:-olauda-auth}"
BACKUP_TIME="${BACKUP_TIME:-03:00}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-28}"
# Checked at start: a time `date` cannot read would only fail at the first
# scheduled run, leaving the stack up without a single backup.
if ! [[ "$BACKUP_TIME" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]]; then
    echo "BACKUP_TIME must be HH:MM in UTC, not '${BACKUP_TIME}'." >&2
    exit 2
fi
if ! [[ "$BACKUP_RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]]; then
    echo "BACKUP_RETENTION_DAYS must be a whole number of days." >&2
    exit 2
fi

# Its heartbeat tells the superadmin overview whether backups keep coming.
readonly WORKER=database-backup

# rclone reads its remotes from the environment: `store` is the bucket,
# `vault` encrypts what goes into it. File names stay readable, so backups
# can be listed and expired by age without the passphrase. With no config
# file, rclone stops looking for one and warning that it found none.
export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_STORE_TYPE=s3
export RCLONE_CONFIG_STORE_PROVIDER="$BACKUP_S3_PROVIDER"
export RCLONE_CONFIG_STORE_ENDPOINT="$BACKUP_S3_ENDPOINT"
export RCLONE_CONFIG_STORE_REGION="$BACKUP_S3_REGION"
export RCLONE_CONFIG_STORE_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID"
export RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_VAULT_TYPE=crypt
export RCLONE_CONFIG_VAULT_REMOTE="store:${BACKUP_S3_BUCKET}/${BACKUP_S3_PREFIX}"
export RCLONE_CONFIG_VAULT_FILENAME_ENCRYPTION=off
export RCLONE_CONFIG_VAULT_DIRECTORY_NAME_ENCRYPTION=false
RCLONE_CONFIG_VAULT_PASSWORD="$(rclone obscure "$BACKUP_ENCRYPTION_PASSPHRASE")"
export RCLONE_CONFIG_VAULT_PASSWORD

log() {
    printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

# Every step checks its own result: bash ignores `set -e` inside a function
# whose caller handles its failure, as `schedule` does.
backup_now() {
    local name dump size
    name="olauda-$(date -u +%Y%m%dT%H%M%SZ).dump"
    dump="$(mktemp)" || return 1
    # Written to a file first, so a dump that fails midway never reaches the
    # bucket as a backup that looks complete.
    trap 'rm -f "${dump:-}"; trap - RETURN' RETURN

    pg_dump --format=custom --dbname="$DATABASE_URL" --file="$dump" || return 1
    size="$(stat -c %s "$dump")" || return 1
    rclone copyto --s3-no-check-bucket "$dump" "vault:${name}" || return 1
    log "Stored ${name} (${size} bytes)."

    rclone delete --min-age "${BACKUP_RETENTION_DAYS}d" vault: || return 1
    # Only a run that also pruned the old backups counts as done. The list
    # the superadmins see keeps what the bucket keeps.
    psql --quiet --no-psqlrc --single-transaction --set=ON_ERROR_STOP=1 \
        --dbname="$DATABASE_URL" \
        --set=name="$name" --set=size="$size" --set=worker="$WORKER" \
        --set=retention_days="$BACKUP_RETENTION_DAYS" <<'SQL' || return 1
INSERT INTO database_backups (name, size_bytes) VALUES (:'name', :'size'::bigint);
DELETE FROM database_backups
WHERE completed_at < now() - make_interval(days => :'retention_days'::int);
INSERT INTO worker_heartbeats (worker, succeeded_at) VALUES (:'worker', now())
ON CONFLICT (worker) DO UPDATE SET succeeded_at = EXCLUDED.succeeded_at;
SQL
}

seconds_until_next_run() {
    local now next
    now="$(date -u +%s)"
    next="$(date -u -d "today ${BACKUP_TIME}" +%s)"
    if (( next <= now )); then
        next="$(date -u -d "tomorrow ${BACKUP_TIME}" +%s)"
    fi
    echo $(( next - now ))
}

schedule() {
    # Stops at once when the container stops, instead of after the sleep.
    trap 'exit 0' TERM INT
    while true; do
        local wait
        wait="$(seconds_until_next_run)"
        log "Next backup in ${wait} seconds."
        sleep "$wait" &
        wait $!
        # A failed run is retried the next day; the overview shows the gap.
        backup_now || log "Backup failed."
    done
}

restore() {
    local name="${1:?Name the backup to restore, as \`list\` shows it.}"
    local dump
    dump="$(mktemp)" || return 1
    trap 'rm -f "${dump:-}"; trap - RETURN' RETURN

    rclone copyto "vault:${name}" "$dump" || return 1
    # One transaction, stopping at the first error: a restore either replaces
    # the whole database or leaves it as it was.
    pg_restore --clean --if-exists --no-owner --single-transaction --exit-on-error \
        --dbname="$DATABASE_URL" "$dump" || return 1
    log "Restored ${name}."
}

case "${1:-schedule}" in
    schedule) schedule ;;
    now) backup_now ;;
    list) rclone lsl vault: ;;
    restore) restore "${2:-}" ;;
    *)
        echo "Usage: olauda-backup [schedule|now|list|restore <name>]" >&2
        exit 2
        ;;
esac
