# AGENTS.md

## General

- Idiomatic, modern code that follows the language's conventions and this codebase's. Clarity over cleverness; one responsibility per function.
- Code explains itself through explicit names (`user_in_tenant()`, not `check()`; names are free) and types that carry intent. Comment only the why: non-obvious security decisions (why constant-time comparison), performance trade-offs, external constraints or specifications.
- Tenant isolation, CSRF validation, encryption and input validation happen implicitly through the architecture.
- Avoid unnecessary allocations, blocking operations and database queries. Profile before optimizing.
- Test business logic; skip boilerplate. Write so a reviewer grasps the intent quickly.

## Rust backend

- Queries: only `sqlx::query!()` / `sqlx::query_as!()` (compile-time checked), never `sqlx::query()`. Run `cargo sqlx prepare` after any query change. Minimize round-trips; batch when sensible.
- Lean on the type system: newtypes for IDs (`struct UserId(i64)`), invalid state unrepresentable, extract early and fail loudly.
- Return `Result` mapped to `AppError`; no panics in production code. Error messages help debugging without leaking internals.
- Async all the way in handlers; never block the executor. CPU-bound work (scrypt, hashing) goes to `tokio::task::spawn_blocking`.
- References over `clone()` in hot paths. Log sparingly: `tracing::` at critical points only.

**API contract:**
- Every handler takes and returns typed DTOs (`Deserialize`/`Serialize` + `utoipa::ToSchema`), never `serde_json::Value` or `json!`, and carries `#[utoipa::path]`. Routes are registered with `utoipa_axum` (`OpenApiRouter`, `routes!`), so the spec cannot drift from the router.
- Errors leave as `ErrorBody`; a reason the client acts on gets an `ErrorCode`, never a parsed message.
- After changing the API: `UPDATE_OPENAPI=1 cargo test` (rewrites `server/openapi.json`), then `pnpm api:types` in `app/`. CI fails if either is stale.

**Live updates:**
- Every write publishes a `Notice` with `realtime::publish` after the change, inside its transaction when it has one, so a rolled-back change is never announced. A change that revokes sessions publishes only after the revocation, so open streams recheck the revoked state.
- Events name what changed (scope + topic), never its content; clients reload through the regular, authorized endpoints. A new kind of data gets a topic, not a payload.

## Vue 3 frontend

### File organization (`app/src`)

Every file has one owner; its location and name say who that is and what kind of file it is. Ask "which feature is this about?" before "who uses it?".

```
src/
  main.ts  App.vue
  api/        transport every request shares: typed client, generated schema, query client, error mapping, reauth hook, file storage
  i18n/  router/  assets/
  common/     domain-free building blocks: no imports from shell/ or modules/, no feature i18n keys
    components/  Base* design-system components, registered globally
    composables/ utils/ types.ts
  shell/      the frame around every page: layouts, header, sidebar, tab bar, modal host, not-found page
    components/ composables/ pages/ stores/ utils/
  modules/<feature>/   everything one feature owns
    pages/ components/ composables/ stores/ utils/ types.ts
```

- Modules: `account` (the signed-in user: settings, preferences, profile), `admin` (platform admin), `announcements`, `auth` (session, sign-in and sign-up, MFA, reauth), `courses` (subjects, courses, enrollment, course setup), `dashboard`, `groups` (membership, the group on screen, permissions, invites, group settings), `schedule`, `search`, `tasks` (group tasks), `todos` (private todos).
- A file lives in the module that owns its concept, even when other modules use it more; they import it from there. Domain-bound code never moves to `common/` (task swipe actions stay in `tasks`; `todos` imports them).
- Domain-free code stays in its only module until a second module needs it, then moves to `common/`. Exception: every generic UI primitive is a `Base*` component in `common/components`, however many modules use it.
- A module has only the folders it needs, all flat (no subfolders in `components/`, `composables/`, …); related files group by name prefix.
- Import from the same folder with `./`, everything else with `@/`, never `../`. No barrel `index.ts` files.

**What gets its own file:**
- Component: every route (page or layout); every component used in more than one place; every modal, menu or sheet; every part of a page that stands on its own with a name a reader would look for (a settings tab, a dashboard section, a card, a row, a toolbar), getting its data as props or loading it itself. A few lines of markup, or a fragment that only works with its parent's state, stay in the parent. Length alone is no reason to split a cohesive component.
- Composable: stateful logic (reactivity, lifecycle, provide/inject, a store). One concern each; a composable may combine others.
- Util: logic without Vue (calculations, mapping API data, formatting). Pure logic longer than a few lines moves out of components and composables into `utils/` and is tested there.
- One store per file. Types shared within a module go in its `types.ts`; a type used by one file stays in that file.
- Group functions by concept: not one function per file, never grab-bag files (`helpers.ts`, `misc.ts`). A file that only wraps a few lines for one consumer belongs in that consumer.
- Delete what nothing imports.

### Naming

- Components: PascalCase, at least two words, file name = component name. Prefix is the owner: `Base` in `common/`, `App` in `shell/`, the singular module name in a module (`Task`, `Todo`, `Group`, `Course`, `Account`, `Auth`, `Admin`, `Announcement`, `Dashboard`, `Schedule`, `Search`). Then general to specific, so related files sort together: `GroupSettingsMembers`, `GroupSettingsMembersInvites`, `AccountMenuTheme`.
- Role suffixes: `*Page` (route without child routes) and `*Layout` (route framing child routes) live only in `pages/`, and `pages/` holds nothing else; `*Modal` (root is `BaseModal` or another modal); `*Menu` (floating menu); `*Form` (inline form).
- Base components are registered globally and never imported; every other component is imported explicitly.
- Composables: `use<Thing>.ts` exporting `use<Thing>` plus its own types and constants. A function without reactivity, lifecycle or injection is not a composable: it goes to `utils/` without `use`.
- Stores: Pinia setup stores in `stores/`, named after the store (`useUserStore.ts`). A store that only opens one modal is `use<Name>Modal` (`useTaskFormModal`).
- Utils: camelCase file named after the concept (`dueDate.ts`, `invites.ts`), tests beside it (`dueDate.test.ts`).
- Types: a module's shared types in its `types.ts`; `common/types.ts` only for domain-free shapes.
- No kebab-case or snake_case `.ts`/`.vue` file names, except where a tool requires it (`vite-env.d.ts`). Route names are kebab-case (`group-tasks`).

### Server state

- Requests go through the typed client only: `unwrap(api.GET('/path/{id}', { params, body }))` from `@/api/client`. No `fetch`, no axios, no hand-built URLs, no hand-written copies of API types (import them from `@/api/schema`).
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

- Only i18n text reaches the user, never the API's `error` text or `err.message` (English, for debugging). Use `apiErrorMessage(err, fallback)`, which also covers rate limits.
- Keys: `<section>.errors|success|notices.<name>` in the section that owns the thing (`tasks.notes.errors.save`), reused from anywhere; each object holds only its kind; `common.*` only for messages that belong to no feature. Actions are `<verb>[_<object>]` (`load`, `delete_course`), with the same name for error and success (`tasks.errors.report` / `tasks.success.report`); input is `<field>_<problem>` (`title_missing`, `title_too_long`); API reasons and notices name the condition (`name_taken`, `locked`, `already_member`). No `_failed`/`_error` suffixes.
- Wording: one or two short sentences ending with a period, the second only for what to do next. No "please"/"bitte", no exclamation marks. German uses "du".
- **Errors:** for every failed user action and every load that leaves a view empty; none after a cancel (closed dialog, declined confirm, went back on Google). A specific reason only when the user can act on it (wrong code, name taken, locked, too large); the API names it with a `code`. "Couldn't save the note." / "Die Notiz konnte nicht gespeichert werden."; field errors say what to do: "Enter a title." / "Gib einen Titel ein." Never "error", "failed to", "request", "server" or "token".
- **Success:** silent; the changed screen confirms it (deleting, saving, toggling, adding, a copy button turning into a check mark). Toast only when the result is out of sight: off screen (copied to the clipboard, reported, email sent, task added from a form opened outside its list) or the action took the user away (password changed, group or account deleted). Past-tense fact: "Link copied." / "Link kopiert." No "successfully"/"erfolgreich".
- **Notices** (info, warning): only something unexpected to know or act on: why the user was redirected, an action to repeat, recovery codes running low.
- **Button labels** (buttons, menu items, dialog submits): English title case, "Delete Task", "Sign In with Google", "Use a Code from the Authenticator App". Articles, coordinating conjunctions and prepositions stay lowercase unless first or last; verb particles are capitalized ("Set Up", "Sign Out", "Move Up"). German keeps normal capitalization.
