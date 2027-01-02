# AGENTS.md

Only what the code doesn't show or what is easy to get wrong. For everything else, follow the code next to your change.

- Names explain the code; comments only say why (a security decision, a trade-off, an outside constraint).
- Test logic, not boilerplate. Delete what nothing uses.

Before changing how something is built rather than what it does, read [docs/decisions.md](docs/decisions.md); a change to one of them is made there too.

## Repository

Split by domain. Each part is a project of its own, with its own lockfile, Dockerfile and CI job.

- `services/app`: `client` (Vue; app.olauda.com and the Capacitor iOS and Android apps), `server` (the API, Rust; api.olauda.com), `db`
- `services/auth`: `client` (the auth client: sign-in, sign-up and account pages, Vue), `server` (the authorization server or AS, Rust), `db`; both on auth.olauda.com
- `services/homepage/client` (Nuxt), `services/geoip/server` (Rust), `services/analytics/db` (Umami's Postgres)
- `deploy/`: one Compose stack per part, plus proxy, converter, broker (Redis) and analytics
- `dev/`: everything on one computer with `node dev`, start data and stand-ins for outside services included ([dev/README.md](dev/README.md)). Changed a table, an outside call or a contract the start data uses: adapt it here too, then `node dev reset` and `node dev test`.

Rules:

- Domains share no code. Copy what a second one needs, and drop from the copy what it doesn't use.
- Only contracts cross domains: the AS's `openapi.json` and `asyncapi.json`. The API's copies of those types are tested against them.
- A stack holds only its own secrets and declares its variables in its `.env.example`. Networks between stacks and data volumes belong to the server (`deploy/host/olauda`), so stacks name them as external.
- "Login" means the login page only, never the auth domain.

## After a change

- Rust: `cargo fmt`, `cargo clippy --all-targets`, `cargo test` in the server. Changed a query: `node dev prepare` while the local stack runs.
- Changed a handler, DTO or event: `UPDATE_OPENAPI=1 cargo test`, then `pnpm api:types` in each client that reads it (`services/app/client` reads both servers, `services/auth/client` the AS).
- Clients: `pnpm typecheck`, `pnpm test`, ESLint and Prettier on the files you touched.
- Never set the native apps' version by hand; CI numbers every build.

## Auth

Read [docs/auth-architecture.md](docs/auth-architecture.md) before changing anything about sign-in, sessions, tokens or AI assistants. Always:

- The AS owns identity, credentials and sessions; the API owns everything else, `users` included (`id` = the token's `sub`). Neither reads the other's database, and no credential reaches the API's.
- The user enters a credential (password, code, passkey, Google, Apple) only on the AS's pages. Anything that takes one is an account action (`openAccountAction`).
- The browser never holds a token. Cookies are `__Host-` cookies.
- Follow the standards; nothing home-grown. The API verifies tokens locally and never introspects.
- The app never calls the AS (only the native apps' token requests do): settings go through the API, which passes on the user's address and user agent (`OnBehalf`) and the AS's errors unchanged. `/internal` is never routed from the internet.
- AI assistants act only through the fixed tools in `agents::tools`, with the member's own permissions (`Reach::MemberOnly`). A tool that changes something needs `groups:write` and counts against `agents::limits`. No tool deletes, uploads, or touches the account or other members. State a new tool's changes in the consent text (`auth.connect_assistant`) and the AI assistant settings.

## Servers

- Queries only through `sqlx::query!` and `query_as!`.
- Modules import each other in one direction only, never in a circle; `common`, `config`, `error` and `state` are the frame and don't count. Two that need each other: what joins them belongs in the one above (`reports` on `items`, `uploads` on `assets`) or in one of its own (`auth_events`, `schedule_editor`). `tests/module_imports.rs` tests it.
- Only the module that owns a table writes it, on `users`, `groups` and `user_roles` the one that owns the column. Others call its function with their transaction (`&mut PgConnection`), which returns the `Notice`s to publish. Reading across modules is a join, never a call per row.
- A migration leaves the release before it working, so that one can be rolled back to. Removing, renaming or requiring something takes two releases: one stops using it, a later one removes it (`common::migrations` tests it).
- Typed DTOs in and out, routes through `utoipa_axum`'s `routes!`. A reason the client acts on gets an `ErrorCode`, never a message to parse.
- Every write publishes a `Notice` (`realtime::publish`) inside its transaction; one that revokes sessions publishes after the revocation. It names scope and topic, never content: new data gets a topic, not a payload.
- Live updates are NDJSON, never server-sent events. Nothing in between may buffer lines.
- Services tell each other what happened through outbox events, never by HTTP and never straight from a handler: [docs/event-architecture.md](docs/event-architecture.md).

## Clients

`src/` holds `api/` (transport), `common/` (domain-free), `shell/` (the frame around pages) and `modules/<feature>/`. `api/` and `common/` import nothing from `shell/` and `modules/`. Modules that import each other are listed in the app's `imports.test.ts`: the list only gets shorter.

- A file lives in the module that owns its concept, even if others use it more. Domain-free code moves to `common/` once a second module needs it; generic UI is always a `Base*` component there.
- Folders are flat. Import with `./` from the same folder, otherwise `@/`. No barrel files.
- Component names start with their owner (`Base`, `App`, or the module in the singular) and go from general to specific: `GroupSettingsMembersInvites`. `*Page` and `*Layout` are routes and alone live in `pages/`; `*Modal`, `*Menu` and `*Form` say what they are. `Base*` components are global, never imported.
- A function without reactivity, lifecycle or injection goes to `utils/`, not into a composable. No `helpers.ts`.
- Requests go through the typed client (`unwrap(api.GET(…))`), types come from the generated schema. Only streams use `fetch`.
- Server data lives in TanStack Query, never in Pinia. A module's keys and `queryOptions` are in one `utils/<concept>Queries.ts`; group data is keyed `groupKeys.topic(groupId, topic)`, and new topics join `shell/utils/liveUpdates.ts` with a test.
- Write the cache optimistically only for toggles and reordering. Never await `cancelQueries` before the write: it reverts within the call.
- `useLoadErrorToast` reports a failed load only when the view stays empty. Background refetches fail silently.
- What takes place in a week comes from `lessonsOfWeek` (on the server `timetable::lessons_on`), never from the timetable's weekdays: some lessons are only in A or only in B weeks, and a group's timetables follow each other. Times and school days go by the date too (`timesOn`, `hasSchoolOn`); the group's own `scheduleConfig` and `schoolDays` are only those from today on.
- Load native-only code with `import()` behind `isNativeApp`, so the web bundle has no Capacitor plugin.
- Icons come from `@/common/icons`, named by what they stand for, each with Apple's symbol and the web's drawing. What opens or creates a thing has the icon of that thing ("New Note" that of the notes); only what is done to the thing already open has the icon of the action.
- iOS shows the system's tab bar above the web view, even on iPad, which has no web sidebar: style what sits beside the sidebar with the `sidebar` variant, not `lg`. Menus open as system menus when built from `BaseMenuButton`, `BaseSubmenu` and `BaseMenuDivider`.

## Text

Before changing anything a user reads (locales, emails), read [docs/style-guide.md](docs/style-guide.md). Users only see i18n text, never the API's `error` or `err.message`: `apiErrorMessage(err, fallback)`. Never weaken a wording test to fit a text. Only the superadmin pages (`modules/admin`) are in English alone, their texts in the code instead of the locales.
