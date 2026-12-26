# AGENTS.md

## General

- Idiomatic, modern code that follows the language's conventions and this codebase's. Clarity over cleverness; one responsibility per function.
- Code explains itself through explicit names (`user_in_tenant()`, not `check()`; names are free) and types that carry intent. Comment only the why: non-obvious security decisions (why constant-time comparison), performance trade-offs, external constraints or specifications.
- Tenant isolation, CSRF validation (exact `Origin` check), encryption and input validation happen implicitly through the architecture.
- Avoid unnecessary allocations, blocking operations and database queries. Profile before optimizing.
- Test business logic; skip boilerplate. Write so a reviewer grasps the intent quickly.

## Repository layout

The repository is split by domain, not by technology: each domain holds everything it ships, and each part of it is a project of its own (own lockfile, own Dockerfile, own CI job).

```
services/           every domain
  app/              the Olauda app
    client/         Vue app, app.olauda.com, and the iOS and Android apps (Capacitor)
    server/         the API (Rust), api.olauda.com
    db/             the API's Postgres: migrations, image, backup
  auth/             identity and sign-in
    client/         the auth client: sign-in, sign-up and their steps (Vue), auth.olauda.com
    server/         the authorization server (Rust), auth.olauda.com
    db/             its Postgres: migrations, image, backup
  homepage/client/  olauda.com (Nuxt, with its own server rendering)
  geoip/server/     the GeoIP lookup the authorization server asks (Rust)
  analytics/db/     the Postgres of our Umami, which counts the homepage's visits: image, backup
deploy/             a Compose stack per domain part (app, app-db, auth, auth-db, geoip, homepage, analytics-db), proxy, converter, broker (Redis, the event broker), analytics (Umami), the server's scripts
docs/
```

- Domains share no code. A building block two of them need (a component, a composable, token verification, a DTO) is copied, and each copy belongs to its domain from then on. Delete from a copy what its domain does not use.
- What crosses a domain is a contract, never a module: the authorization server's `services/auth/server/openapi.json` for its API and `services/auth/server/asyncapi.json` for its events. The API's copies of its types are tested against them (the contract tests of `identity::service_api` and `identity::auth_events`), and the app generates `src/api/authSchema.d.ts` from `openapi.json` for the native apps' token requests.
- A new service or app gets a domain folder in `services/` with the parts it has (`client/`, `server/`, `db/`), not a folder per technology.
- Each domain deploys as a stack of its own, and its database as another, so a release never restarts a database or another domain. A stack declares its variables in `deploy/<stack>/.env.example` and holds only its own secrets. Networks between stacks and the volumes of databases and the broker belong to the server (`deploy/host/olauda` creates them); stacks name them as external, never own them.
- Names say which part is meant: the auth client (`services/auth/client`), the authorization server or AS (`services/auth/server`). "Login" means signing in itself only (the login page, `/auth/login`), never the auth domain or its pages.

## Rust backend

Two separate Cargo projects: the API (`services/app/server`, package `app-server`) and the authorization server (`services/auth/server`, package `auth-server`); each keeps its own copy of the protocol they speak (token claims and verification in `common::tokens`, keys in `common::keys`, `ErrorCode`, the settings and service DTOs, the events). In the project you changed, run `cargo fmt`, `cargo clippy --all-targets` and `cargo test`. Migrations live in the domain's `db/migrations` (`sqlx::migrate!("../db/migrations")`). [docs/auth-architecture.md](docs/auth-architecture.md) is the plan of record for everything below about sign-in.

**Identity and tokens:**
- The authorization server (AS) owns identity and credentials: accounts, passwords, second factors, passkeys, Google links, sessions, security events of sign-in. The API owns `users` (id = the token's `sub`, created just in time by `identity::users::admit`) and everything else. Neither reads the other's database; a credential column never goes into the API's.
- Tokens follow the standards, nothing home-grown: EdDSA (Ed25519) JWTs with `kid`, access tokens per RFC 9068 (`typ` `at+jwt`, `aud` `https://api.olauda.com`, 5 minutes), authorization code with PKCE S256, rotating refresh tokens with reuse detection, `private_key_jwt` client authentication (RFC 7523), revocation (RFC 7009), RP-initiated logout, `iss` in authorization responses (RFC 9207). Verification pins algorithm, issuer, audience and type through `common::tokens::verify`.
- The API verifies access tokens locally against the AS's JWKS and never introspects. Revocation works through refused refreshes; bans and deletions are the API's own checks.
- Exactly two first-party clients exist, fixed in code: `olauda-api` (confidential, the web app's backend) and `olauda-native` (public, PKCE). A new first-party client is a code change, not a registration. The only clients that register themselves are AI assistants (`agents` in both servers): public, PKCE, an `agent-` id, consent on every authorization, and tokens whose audience is the MCP endpoint (`https://api.olauda.com/mcp`) and nothing else.
- AI assistants act through the API's MCP endpoint only, with a fixed list of tools (`agents::tools`) that go through the same services and permission checks as the app, as the member the user is (`Reach::MemberOnly`, never a superadmin's reach). A changing tool needs `groups:write` and counts against the assistant's pace (`agents::limits`); no tool deletes, uploads files or touches the account or other members. A new tool states what it changes in the consent page's text (`auth.connect_assistant`) and the AI assistant settings.
- The browser never holds a token. The API keeps the web session (`web_sessions`, refresh token sealed) behind the host-only `__Host-session` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`); cookies set by either server are `__Host-` cookies, never with a `Domain`. The native apps send `Authorization: Bearer`.
- Security settings stay in the app: the API forwards them to the AS's service API (`/internal`, service token from `client_credentials`) with `identity::client::AuthServerClient`, naming user and session in `x-olauda-user` / `x-olauda-session` and passing on the client's address and user agent. The AS decides (recent authentication included) and its errors pass through unchanged (`AppError::Forwarded`). `/internal` is never routed from the internet.
- Credentials are entered at the AS only: a password, a second-factor code, recovery codes, a passkey ceremony or a Google round trip never passes the app or the API. Anything that takes one is an account action (`account_actions` in the AS, `openAccountAction` in the app): the app gets a one-time link through the API and opens the auth client's page for it (in the same tab on the web, like signing in, never a window of its own; the system's browser for signing in in the native apps), which hands only the outcome back. Confirming who the user is (reauth) is one of them.
- Native app versions are numbered by the day they were built, `YYYY.MMDD.N`: Native Apps runs `services/app/client/scripts/bump-version.mjs` for every build and commits the new version; nobody sets it by hand. Native apps send `X-Client-Platform` and `X-Client-Version`; superadmins set the oldest version each platform is served (`access_controls`, the admin's access page) once a newer one is live in that store, and without a minimum every version is served. The API keeps the minimums in memory (`common::app_version::AppVersionGate`, loaded at start, replaced on every change) and always serves the newest version it was built with; anything older than the minimum gets `426` with `ErrorCode::ClientOutdated`. `/app-config` and the other `system` routes stay outside the gate, so an outdated app can still learn the minimum.
- Emails are the AS's (`services/auth/server/src/common/email/`); the API only reads Resend's statistics.
- Sessions are the AS's: a change to `refresh_tokens` reaches the API as an event (trigger → `event_outbox` → relay → `auth:events` → `identity::auth_events`), never through a call the AS code makes itself, so every path that starts or ends a session is covered. A superadmin view of AS data merges it through the service API, never by reading the AS's database.
- A call from the API to the AS on a user's behalf passes on the user's address and user agent (`OnBehalf`, `token_request`), so the AS records and rate-limits the user, not the API.

- Queries: only `sqlx::query!()` / `sqlx::query_as!()` (compile-time checked), never `sqlx::query()`. Run `cargo sqlx prepare` in the server after any query change. Minimize round-trips; batch when sensible.
- Lean on the type system: newtypes for IDs (`struct UserId(i64)`), invalid state unrepresentable, extract early and fail loudly.
- Return `Result` mapped to `AppError`; no panics in production code. Error messages help debugging without leaking internals.
- Async all the way in handlers; never block the executor. CPU-bound work (scrypt, hashing) goes to `tokio::task::spawn_blocking`.
- References over `clone()` in hot paths. Log sparingly: `tracing::` at critical points only.

**API contract:**
- Every handler takes and returns typed DTOs (`Deserialize`/`Serialize` + `utoipa::ToSchema`), never `serde_json::Value` or `json!`, and carries `#[utoipa::path]`. Routes are registered with `utoipa_axum` (`OpenApiRouter`, `routes!`), so the spec cannot drift from the router.
- Errors leave as `ErrorBody`; a reason the client acts on gets an `ErrorCode`, never a parsed message.
- After changing a server: `UPDATE_OPENAPI=1 cargo test` in it (rewrites its `openapi.json`, and the AS's `asyncapi.json`), then `pnpm api:types` in every client that reads it: `services/app/client` for both servers (`src/api/schema.d.ts`, `src/api/authSchema.d.ts`), `services/auth/client` for the AS (`src/api/schema.d.ts`). A changed AS type the API copies needs the copy changed too, or the contract test fails. CI fails if anything is stale.
- An endpoint the app needs for settings lives on the API, even when it forwards to the AS; the app never calls the AS. Only the auth client and the native apps' token requests do.

**Events between services:** [docs/event-architecture.md](docs/event-architecture.md) is the plan of record.
- A service tells others what happened through events on the broker (Redis streams, the broker stack); a call to another service's API only asks for something. No HTTP notices between services.
- Transactional outbox: an event is recorded in the producer's own database in the transaction of its change (`record_event()`, from a trigger wherever every path that makes the change must be covered), and only the service's relay talks to the broker. Never publish to the broker from a handler.
- One stream per producer, `<domain>:events`; one consumer group per consuming service, named after it. Each service has a broker user of its own that may add only to its own streams and read only the ones it consumes; a new stream or consumer gets its permissions in `deploy/broker/compose.yaml`.
- Delivery is at least once: handlers are idempotent (by their effect, or by recording the event `id`), acknowledge only after their transaction committed, and acknowledge a type they do not know. An event makes a change reach others promptly; correctness never depends on it arriving.
- Events name what changed, like live updates, never its content or anything secret. A consumer copies the producer's event types and tests them against its `asyncapi.json`; a field consumers read is never changed, a new type is added instead.
- Consumers read through `common::event_consumer` (a `Subscription` and an `EventHandler`), and each consumer group shows its backlog in the superadmin's background jobs.

**Live updates:**
- Every write publishes a `Notice` with `realtime::publish` after the change, inside its transaction when it has one, so a rolled-back change is never announced. A change that revokes sessions publishes only after the revocation, so open streams recheck the revoked state.
- Events name what changed (scope + topic), never its content; clients reload through the regular, authorized endpoints. A new kind of data gets a topic, not a payload.
- Streams go out through `realtime::feed::into_stream` as NDJSON, never as server-sent events; anything between server and client (compression, proxies) must pass each line on at once.

## Vue 3 frontend

### File organization (`services/app/client/src`, `services/auth/client/src`)

Every file has one owner; its location and name say who that is and what kind of file it is. Ask "which feature is this about?" before "who uses it?".

Both clients follow the same layout; each is its own Vite project with its own `index.html`, `src/main.ts`, `src/App.vue` and `src/router/index.ts`. `services/app/client` also builds the iOS and Android apps with `pnpm build:ios` and `pnpm build:android` respectively. Both set `VITE_CLIENT=native`. `@lucide/vue` stands for `common/utils/appIcons.ts`, which draws the icons of the app's places (home, tasks, schedule, notes, search, sidebar) itself and passes on Lucide's others; in the iOS build it stands for `common/utils/iosIcons.ts`, which maps them to SF Symbols. The iOS app shows the system's own tab bar over the web view (`AppNativeTabBar`, `ios/App/App/AppShellController.swift`): at the bottom, at the screen's side on an iPhone Duo, and in the middle of the header on an iPad, which never shows the web's sidebar (style what sits beside the sidebar with the `sidebar` variant, not `lg`). It hides while an overlay covers it, since every overlay is drawn below it, and opens a `BaseMenu` as a system menu whenever its content fits one (`common/utils/nativeMenu.ts`; anything else keeps the web menu): menu items say what they show through `BaseMenuButton`, `BaseSubmenu` and `BaseMenuDivider`. `services/auth/client` has the modules `auth` (signing in and up) and `account` (the pages of account actions) and talks only to the AS, which serves it from its own origin.

```
src/
  main.ts  App.vue
  api/        transport every request shares: typed client, generated schema, query client, error mapping (app: also the AS's client for native token requests, reauth hook, file storage, platform and native session with its browser for signing in)
  i18n/  router/  assets/
  common/     domain-free building blocks: no imports from shell/ or modules/, no feature i18n keys
    components/  Base* design-system components, registered globally
    composables/ utils/ types.ts
  shell/      the frame around every page: layouts, header, sidebar, tab bar, modal host, not-found page
    components/ composables/ pages/ stores/ utils/
  modules/<feature>/   everything one feature owns
    pages/ components/ composables/ stores/ utils/ types.ts
```

- A building block both clients need is copied into each (see Repository layout); the copies are maintained separately.
- Modules of the app: `account` (the signed-in user: settings, preferences, profile), `admin` (platform admin), `announcements`, `auth` (session, sign-in and sign-up, MFA, reauth, opening account actions), `courses` (subjects, courses, enrollment, course setup), `groups` (membership, the group on screen, permissions, invites, group settings), `home` (the group's start page), `notes` (the group's notes from class: the library, its shelves per course, and the lessons notes come from), `schedule`, `search`, `tasks` (group tasks).
- A file lives in the module that owns its concept, even when other modules use it more; they import it from there. Domain-bound code never moves to `common/` (dismissible notices stay in `account`; `tasks` and `schedule` import them).
- Domain-free code stays in its only module until a second module needs it, then moves to `common/`. Exception: every generic UI primitive is a `Base*` component in `common/components`, however many modules use it.
- A module has only the folders it needs, all flat (no subfolders in `components/`, `composables/`, …); related files group by name prefix.
- Import from the same folder with `./`, everything else with `@/`, never `../`. No barrel `index.ts` files.

**What gets its own file:**
- Component: every route (page or layout); every component used in more than one place; every modal, menu or sheet; every part of a page that stands on its own with a name a reader would look for (a settings tab, a home section, a card, a row, a toolbar), getting its data as props or loading it itself. A few lines of markup, or a fragment that only works with its parent's state, stay in the parent. Length alone is no reason to split a cohesive component.
- Composable: stateful logic (reactivity, lifecycle, provide/inject, a store). One concern each; a composable may combine others.
- Util: logic without Vue (calculations, mapping API data, formatting). Pure logic longer than a few lines moves out of components and composables into `utils/` and is tested there.
- One store per file. Types shared within a module go in its `types.ts`; a type used by one file stays in that file.
- Group functions by concept: not one function per file, never grab-bag files (`helpers.ts`, `misc.ts`). A file that only wraps a few lines for one consumer belongs in that consumer.
- Delete what nothing imports.

### Naming

- Components: PascalCase, at least two words, file name = component name. Prefix is the owner: `Base` in `common/`, `App` in `shell/`, the singular module name in a module (`Task`, `Note`, `Group`, `Course`, `Account`, `Auth`, `Admin`, `Announcement`, `Home`, `Schedule`, `Search`). Then general to specific, so related files sort together: `GroupSettingsMembers`, `GroupSettingsMembersInvites`, `AccountMenuTheme`.
- Role suffixes: `*Page` (route without child routes) and `*Layout` (route framing child routes) live only in `pages/`, and `pages/` holds nothing else; `*Modal` (root is `BaseModal` or another modal); `*Menu` (floating menu); `*Form` (inline form).
- Base components are registered globally and never imported; every other component is imported explicitly.
- Composables: `use<Thing>.ts` exporting `use<Thing>` plus its own types and constants. A function without reactivity, lifecycle or injection is not a composable: it goes to `utils/` without `use`.
- Stores: Pinia setup stores in `stores/`, named after the store (`useUserStore.ts`). A store that only opens one modal is `use<Name>Modal` (`useTaskFormModal`).
- Utils: camelCase file named after the concept (`dueDate.ts`, `invites.ts`), tests beside it (`dueDate.test.ts`).
- Types: a module's shared types in its `types.ts`; `common/types.ts` only for domain-free shapes.
- No kebab-case or snake_case `.ts`/`.vue` file names, except where a tool requires it (`vite-env.d.ts`). Route names are kebab-case (`group-tasks`).

### Server state

- Requests go through the typed client only: `unwrap(api.GET('/path/{id}', { params, body }))` from `@/api/client` (in `services/auth/client`, the AS's client), or `authApi` from `@/api/authClient` in the app's native session. No `fetch`, no axios, no hand-built URLs, no hand-written copies of API types (import them from `@/api/schema`, or `@/api/authSchema` in the app). The one exception is live updates: the server streams them as NDJSON (one JSON `Event` per line, `application/x-ndjson`, no SSE), and `openEventStream` in `api/eventStream.ts` reads them with `fetch` on every platform, its URL built by `eventStreamUrl`.
- The app never sees a token on the web: no token in storage, no `Authorization` header. Signing in leaves the app (`startSignIn` in `modules/auth/utils/signIn.ts`); only the native session (`api/nativeSession.ts`) holds tokens, the refresh token in secure storage, the access token in memory. Code that differs per platform asks `isNativeApp` from `@/api/platform` and loads native-only code with `import()`, so the web bundle carries no Capacitor plugin.
- Server data lives in TanStack Vue Query, not in Pinia or refs. Each module keeps its key factory and `queryOptions` factories in one `utils/<concept>Queries.ts` (`taskQueries.ts`); composables read with `useQuery` and write with `useMutation`.
- Group data is keyed `[...groupKeys.topic(groupId, topic), ...]` with the server's live update topic, so `shell/utils/liveUpdates.ts` can invalidate it. A new topic or cross-topic dependency is added there, with a test.
- Mutations invalidate what they change. They write the cache directly (`setQueryData`, rolled back `onError`) only where the user expects instant feedback, such as toggles and reordering. Optimistic writes stay synchronous: `cancelQueries` reverts within the call, so it is never awaited before the cache write.
- A failed load reports through `useLoadErrorToast`, once, and only when the view stays empty. Background refetches of data on screen fail silently.

### Components and state

- Composition API. Thin components; logic in composables. `ref()`, `computed()`, `watch()` used idiomatically; client state in Pinia stores, UI logic in composables.
- Full TypeScript coverage, no `any`.
- Minimal re-renders: `v-memo` and computed properties; avoid watchers where possible. Lazy-load heavy components.
- Tailwind utilities, minimal custom CSS, no magic numbers in styles.
- Navigate with named routes, never hardcoded URLs.

## User-facing text (i18n)

**Before adding or changing any text a user reads (`services/app/client/src/i18n/locales/`, `services/auth/client/src/i18n/locales/`, `services/auth/server/src/common/email/messages.rs`, or a new `t()` call), read [docs/style-guide.md](docs/style-guide.md) and follow it. It defines the wording, the key structure and the terms. Otherwise skip it.**

- Only i18n text reaches the user, never the API's `error` text or `err.message` (English, for debugging). Use `apiErrorMessage(err, fallback)`, which also covers rate limits.
- Keys are written out in full (no prefixes in constants), live in their owner's file, and are reused when they mean the same thing. Dates, times and plurals never get assembled in code from translated pieces.
- Each client's `src/i18n/locales.test.ts` and the email tests in `services/auth/server/src/common/email/render.rs` must pass. Never weaken them to fit a text; fix the text, or change the guide first if a rule is wrong.
