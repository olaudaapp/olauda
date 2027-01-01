# Olauda

Olauda organizes school classes and study groups: tasks, schedule, notes and announcements, on the web, iOS and Android.

Built with Vue 3, TypeScript, Rust and PostgreSQL.

## Run it locally

`node dev` starts everything with made-up groups to test with: [dev/README.md](dev/README.md). To run single parts by hand:

Copy `.env.example` to `.env` in each part you start and fill it in. The API and the authorization server each need a Postgres database of their own and set it up on their first start.

| Part | Folder | Start | Port |
|---|---|---|---|
| App | `services/app/client` | `pnpm install`, `pnpm dev` | 5173 |
| API | `services/app/server` | `cargo run` | 3000 |
| Sign-in pages | `services/auth/client` | `pnpm install`, `pnpm dev` | 5174 |
| Authorization server | `services/auth/server` | `cargo run` | 3002 |
| Homepage | `services/homepage/client` | `pnpm install`, `pnpm dev` | 3001 |
| GeoIP | `services/geoip/server` | `cargo run` | 8080 |

Optional:

- **Redis** passes events between the two servers: `docker run --rm -p 6379:6379 redis:8-alpine`
- **Gotenberg** converts Office documents: `docker run --rm -p 3005:3000 gotenberg/gotenberg:8-libreoffice`
- **GeoIP** shows where a session signed in. It needs a free MaxMind key (`MAXMIND_LICENSE_KEY`).

Run the tests with `pnpm test` or `cargo test` in the part's folder.

## More

- [Deployment](deploy/README.md)
- [Sign-in and accounts](docs/auth-architecture.md)
- [Events between the servers](docs/event-architecture.md)
- [Why it is built this way](docs/decisions.md)
- [Writing text for Olauda](docs/style-guide.md)
