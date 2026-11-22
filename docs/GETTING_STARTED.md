# Olauda

Web platform for schools and student groups.

## Stack

- Vue 3
- TypeScript
- Rust
- PostgreSQL
- Redis (the event broker between the services)
- Docker

## Setup

```bash
git clone https://github.com/jacullmann/olauda.git
cd olauda
```

## Layout

The repository is split by domain; each part is a project of its own.

| Path | What | Commands |
|---|---|---|
| `services/app/client/` | The app (Vue), also built as the iOS and Android apps | `pnpm install`, `pnpm dev`, `pnpm test` |
| `services/app/server/` | The API (Rust) | `cargo run`, `cargo test` |
| `services/app/db/` | The API's database: migrations, image, backup | |
| `services/auth/client/` | The auth client: sign-in and sign-up pages (Vue) | `pnpm install`, `pnpm dev`, `pnpm test` |
| `services/auth/server/` | The authorization server (Rust) | `cargo run`, `cargo test` |
| `services/auth/db/` | The authorization server's database | |
| `services/homepage/client/` | The homepage (Nuxt) | `pnpm install`, `pnpm dev` |
| `services/geoip/server/` | The GeoIP lookup (Rust) | `cargo run` |
| `deploy/` | Compose stacks and the server's scripts | |

Each project's `.env.example` lists its variables. In development the app
runs on port 5173 (API on 3000) and the auth client on 5174, which proxies
the authorization server on 3002. The homepage runs on 3001 and the GeoIP
service on 8080; the GeoIP service needs a free MaxMind license key
(`MAXMIND_LICENSE_KEY`) to download its database. Without the service the
session list just shows no locations. Office documents convert through a local Gotenberg
(`docker run --rm -p 3005:3000 gotenberg/gotenberg:8-libreoffice`). Both
servers pass events through a local Redis
(`docker run --rm -p 6379:6379 redis:8-alpine`); without it they still run,
and the authorization server's events wait in its outbox.

The `.env.example` files name `localhost` addresses for development. The
Compose stacks in `deploy/` set the addresses the services use there, such as
`http://olauda-geoip:8080` and `http://olauda-gotenberg:3000`.
