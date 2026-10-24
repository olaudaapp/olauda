# Olauda

Web platform for schools and student groups.

## Stack

- Vue 3
- TypeScript
- Rust
- PostgreSQL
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
the authorization server on 3002.
