# The authorization server's database

PostgreSQL 18 with pg_cron. It holds passwords, second factors and passkeys, so only the authorization server can reach it. The server runs the migrations in `migrations/` when it starts. Backups, restoring and upgrades: [deploy/README.md](../../../deploy/README.md#backups).

| Job | Deletes |
|---|---|
| `cleanup-auth-state` | expired sessions, sign-ins and codes |
| `cleanup-security-events` | security events after 90 days |
| `record-table-sizes` | nothing, it records table sizes once a day |

The superadmin overview shows what each job has left undone. `event_outbox` is normally empty; if it fills up, the server can't reach the event broker.
