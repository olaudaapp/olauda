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
| `app/client/` | The app (Vue), also built as the iOS and Android apps | `pnpm install`, `pnpm dev`, `pnpm test` |
| `app/server/` | The API (Rust) | `cargo run`, `cargo test` |
| `app/db/` | The API's database: migrations, image, backup | |
| `auth/client/` | The auth client: sign-in and sign-up pages (Vue) | `pnpm install`, `pnpm dev`, `pnpm test` |
| `auth/server/` | The authorization server (Rust) | `cargo run`, `cargo test` |
| `auth/db/` | The authorization server's database | |
| `homepage/client/` | The homepage (Nuxt) | `pnpm install`, `pnpm dev` |
| `geoip/server/` | The GeoIP lookup (Rust) | `cargo run` |
| `deploy/` | Compose stacks and the server's scripts | |

Each project's `.env.example` lists its variables. In development the app
runs on port 5173 (API on 3000) and the auth client on 5174, which proxies
the authorization server on 3002.
