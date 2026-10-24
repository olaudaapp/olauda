# Olauda

A web-based platform for schools and student groups.

## Features

- Tasks and homework management
- Timetable scheduling
- Group workspaces
- Private encrypted notes
- Real-time updates
- Admin and moderation tools

## Stack

- Vue 3
- TypeScript
- Rust
- PostgreSQL
- Docker

## Layout

Split by domain under `services/`: `app/` (client, server, db), `auth/` (client, server, db),
`homepage/client/`, `geoip/server/`. See
[docs/GETTING_STARTED.md](docs/GETTING_STARTED.md).

## Deployment

The stacks, their configuration and how they are deployed: [deploy/README.md](deploy/README.md).
