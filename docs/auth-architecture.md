# Auth Architecture

Olauda separates who someone is from what they may do. The authorization
server (AS) at `auth.olauda.com` owns identities and credentials and issues
tokens. The API at `api.olauda.com` owns everything else and only verifies
tokens. Every client signs in at the AS: the web app through the API as its
backend for frontend (BFF), the native apps directly with PKCE.

| Host | Runs | Code | Database |
|---|---|---|---|
| `auth.olauda.com` | Authorization server, issuer, auth client | `services/auth/server/`, `services/auth/client/` | `services/auth/db/` (own Postgres) |
| `api.olauda.com` | Resource server, BFF for the web app | `services/app/server/` | `services/app/db/` (own Postgres) |
| `app.olauda.com` | Web app (SPA), universal/app link target | `services/app/client/` | — |

The two domains share no code. Each server keeps its own copy of the protocol
(token claims, key handling, `ErrorCode`, the service API's types, the
events); the API's copies are tested against the authorization server's
`openapi.json` and `asyncapi.json`.

Caddy only terminates TLS and routes hosts. It makes no auth decisions.

## Who owns what

| Fact | Owner | Notes |
|---|---|---|
| Email, password hash, MFA secret and recovery codes, passkeys, Google and Apple links | AS `accounts` and its tables | Changed only by the AS. |
| Sessions (refresh token families), sign-in history, auth security events | AS | |
| Profile, preferences, roles, bans, groups and all domain data | API `users` and its tables | `users.id` is the token's `sub`. |
| `users.email` | Replica in the API | Copied from the access token's `email` claim; the AS stays the source. |

The API creates its `users` row just in time: the first request with a valid
token whose `sub` the API does not know inserts it. A deleted account leaves a
tombstone (`deleted_accounts`) for longer than an access token lives, so a
token issued before the deletion cannot bring the account back.

## Clients

| Client | Type | Authenticates with | Redirect URI |
|---|---|---|---|
| `olauda-api` | Confidential | `private_key_jwt` (Ed25519) | `https://api.olauda.com/auth/callback` |
| `olauda-native` | Public | PKCE only | `https://app.olauda.com/app/callback`, the debug builds `/app/debug/callback` |
| `agent-…` (AI assistants) | Public | PKCE only | Whatever it registered: HTTPS, loopback HTTP or an app's own scheme |

`olauda-api` uses two grants: `authorization_code` (+ `refresh_token`) as the
web app's BFF, and `client_credentials` for service calls to the AS's internal
API (scope `accounts`). `olauda-native` uses `authorization_code` with PKCE
(S256) and `refresh_token`. No implicit, password or device grant exists.

The two first-party clients are fixed in code. AI assistants (MCP clients
such as Claude) register themselves and get only what the user grants them;
see [AI assistants](#ai-assistants).

## Tokens

Every token is a JWT signed with EdDSA (Ed25519). Verifiers pin the algorithm,
the issuer, the audience and the type.

| Token | `typ` | `aud` | Lifetime | Claims |
|---|---|---|---|---|
| Access token (RFC 9068) | `at+jwt` | `https://api.olauda.com` | 5 minutes | `iss sub aud exp iat jti client_id sid email auth_time` |
| Service token | `at+jwt` | `https://auth.olauda.com` | 5 minutes | `iss sub=client_id aud exp iat jti client_id scope` |
| Assistant's access token | `at+jwt` | `https://api.olauda.com/mcp` | 5 minutes | `iss sub aud exp iat jti client_id sid email auth_time scope` |
| ID token | `JWT` | client id | 5 minutes | `iss sub aud exp iat auth_time sid nonce email` |
| Client assertion (RFC 7523) | `JWT` | `https://auth.olauda.com` | 1 minute | `iss=sub=client_id aud jti exp iat` |

Refresh tokens are opaque, stored hashed, rotate on every use and belong to a
family (`sid`). A rotated token presented again outside a 30 second grace
window revokes its whole family. The AS publishes its public keys at
`/.well-known/jwks.json`; each key has a `kid`. Rotation adds the new key to
`AUTH_SIGNING_KEYS` as the first entry, keeps the old one listed for at least
the longest token lifetime, then removes it.

The API verifies access tokens locally against the JWKS (cached, refetched on
an unknown `kid`). It never asks the AS whether a token is still valid. A
revoked session therefore ends for native apps when their access token expires
(at most 5 minutes) because the AS refuses its refresh. Web sessions end at
once, since the API deletes its own session row. Bans and deletions are checked
by the API itself on every request.

## Endpoints of the AS

| Endpoint | Purpose |
|---|---|
| `GET /.well-known/openid-configuration` | Discovery |
| `GET /.well-known/oauth-authorization-server` | The same metadata for OAuth clients (RFC 8414), as MCP clients look for it |
| `POST /oauth/register` | Dynamic Client Registration of AI assistants (RFC 7591); `/register` is the auth client's sign-up |
| `GET /.well-known/jwks.json` | Public signing keys |
| `GET /authorize` | Authorization code with PKCE; sends the browser to the auth client when no AS session exists, or to its sign-up for `prompt=create` |
| `GET /authorize/resume` | Answers a parked request once the auth client signed the user in |
| `POST /token` | `authorization_code`, `refresh_token`, `client_credentials` |
| `POST /revoke` | RFC 7009, refresh tokens |
| `GET /userinfo` | OIDC userinfo for an access token |
| `GET /logout` | OIDC RP-initiated logout (`end_session_endpoint`) |
| `/auth/*` | JSON API of the auth client (same origin only), and the start and callback of Google and Apple. Apple posts its answer cross-site (`form_post`), which brings none of the `SameSite=Lax` cookies; `POST /auth/apple/callback` sends it on as a navigation to `GET /auth/apple/callback`, which checks it like Google's |
| `/auth/account-action*` | The pages of account actions: opening one with its ticket, and the steps it takes (same origin only) |
| `/auth/consent/{request}` | What an assistant asks for, and the user's answer (same origin only) |
| `/internal/*` | Service API for `olauda-api`, bearer service token |

## Flows

**Web sign-in.** The app finds no session (`/groups/status` answers
signed out and a refresh is refused). It navigates to
`api.olauda.com/auth/login?returnTo=…`, adding `signUp=true` for an invite,
which becomes `prompt=create`. The API stores state,
nonce and PKCE verifier in a short-lived encrypted cookie and redirects to
`/authorize`. Without an AS session the AS sends the browser to its auth client.
After sign-in the AS issues a code and redirects to
`api.olauda.com/auth/callback`. The API exchanges the code with
`private_key_jwt`, verifies the tokens, upserts the user, stores the session
(`web_sessions`, tokens encrypted at rest) and sets `__Host-session`. Then it
redirects into the app.

**Web requests.** `__Host-session` is host-only on `api.olauda.com`, `Secure`,
`HttpOnly`, `Path=/`, `SameSite=Lax`. The API looks up the session and
verifies the stored access token. An expired access token answers `401` with
code `AUTH_REQUIRED`; the app calls `POST /auth/refresh`, and the API rotates
the tokens at the AS under a row lock, so parallel tabs refresh once.

**Native sign-in.** The app opens `/authorize` with PKCE in the system's
browser for signing in: `ASWebAuthenticationSession` on iOS, an Auth Tab on
Android (`AuthSession`, a plugin the app brings itself). The AS redirects to
`https://app.olauda.com/app/callback`, which that browser hands straight back
to the app, without asking whether to open it: iOS (17.4 and later) checks the
domain's `webcredentials`, Android its `assetlinks.json`. Older iOS versions
show the page in Safari, and a browser without Auth Tabs in a Custom Tab; the
link then reaches the app as a universal link (iOS) or app link (Android). On
iOS the session is ephemeral: the app keeps its own session and needs none of
Safari's cookies, and iOS opens the page without a prompt. The debug builds (`com.olauda.app.debug`) use
`/app/debug/callback`, so they install beside the store apps without either
catching the other's sign-ins; the app's domain vouches for each build
separately. The app checks `state` and `iss`, exchanges the code at `/token`,
keeps the refresh token in the keychain or keystore (the access token only in
memory) and sends `Authorization: Bearer` to the API. After a sign-out it asks
with `prompt=login`, so the system browser's AS session does not let the next
person in. Live updates come as an NDJSON stream read with `fetch`, which
sends the bearer token like any other request.

**Sign-out.** The native apps revoke their refresh token at `/revoke`. The
web app posts `/auth/logout`. The API deletes its session,
revokes the refresh token at the AS and answers with the AS's `/logout` URL,
which ends the AS session and redirects back to the app. Until the page has
left, the app starts no sign-in of its own: a request the ending session
refuses would otherwise navigate to the sign-in first, and the AS, still
knowing the browser, would sign it straight back in.

**Ending a session ends its browser sign-in.** A session (refresh token
family) remembers the AS session (`browser_sessions`) whose code started it.
Whenever the session ends, by signing out, from the session list, by a
superadmin or through reuse detection, a trigger on `refresh_tokens` ends that
AS session too (`services/auth/db/migrations/0005_end_browser_sign_in_with_session.sql`).
Without it, a browser whose session was ended from another device would get a
new code at `/authorize` at once and be signed in again without anyone
signing in.

**Account settings.** The settings stay in the app, but whatever the user
enters for them (a password, a code, a passkey, Google, Apple) reaches only
the AS.
The app shows the state and takes the changes that need no such entry
(signing out devices, removing a passkey or the password, turning off
two-factor authentication, unlinking Google or Apple, deleting the account);
the API
forwards them to the AS's internal API with a service token, naming the user
and session. The AS enforces recent authentication itself, from the session's
`authenticated_at`, and answers `403 REAUTH_REQUIRED` when it lapsed.

**Account actions.** Everything that takes a credential is an account action
on the AS's own pages: confirming who the user is, changing or setting the
password, turning on two-factor authentication, new recovery codes, adding a
passkey, linking Google or Apple. The app asks the API for one
(`POST /auth/account-actions`), which forwards it for the user and session
(`POST /internal/account-actions`) and gets a link back
(`/auth/account-action?ticket=…`). The ticket is random, stored hashed, valid
for five minutes and redeemable once: the browser that opens the link gets the
`__Host-account_action` cookie instead (30 minutes, bound to that action, user
and session) and lands on the auth client's page `/account/<action>`. A step
of another action is refused, and so is any step once the session ended. The
page asks the user to confirm who they are first wherever the change adds a
way into the account (password with second factor, passkey, or Google or
Apple with second factor); a confirmation renews the session's `authenticated_at`, which
also lets the app repeat the action that asked for it. The password is the
exception: changing it asks for the current one, and setting a first one for
an emailed code.

The outcome goes back to the app only, never elsewhere: the AS refuses a
return address off the app's origin. The web app goes there in the same tab,
like a sign-in, never in a window of its own (blocked by popup blockers, a
tab on phones anyway); the page returns to the app's address it left from
with `accountAction` and `outcome` in the query. A confirmation loses the
action that asked for it with the page, so the app asks the user to repeat
it. The native apps open it like a sign-in and get the outcome back in their
callback link. Every change of how an account signs in
(a password, a passkey, a Google or Apple link, two-factor authentication, recovery
codes) is announced by triggers like a session change
(`services/auth/db/migrations/0006_account_actions.sql`), so every open screen
of the account updates. Passkeys are only ever entered at the AS, so it
accepts WebAuthn ceremonies from its own origin alone.

## AI assistants

A user can connect AI assistants that speak the Model Context Protocol (MCP),
such as Claude with Olauda added as a connector, and let them read and act in
their groups. The API is the MCP server at `https://api.olauda.com/mcp`; the
AS is its authorization server. The flow is the one the MCP specification
prescribes, so an assistant needs nothing but that address:

1. The assistant calls `/mcp` without a token and gets `401` with
   `WWW-Authenticate: Bearer resource_metadata=…`, pointing to the API's
   protected resource metadata (RFC 9728,
   `/.well-known/oauth-protected-resource/mcp`), which names the AS.
2. It reads the AS's metadata (`/.well-known/oauth-authorization-server`) and
   registers itself at `/oauth/register` (RFC 7591). Anyone may register: a
   registration is stored as a public client `agent-…` with its name and
   redirect URIs (HTTPS, loopback HTTP, or an app's own scheme; never
   `javascript:`, `data:` and the like), and removed after a day unless a
   user connects it. Whatever authentication it asks for, it is registered
   with `none`.
3. It sends the user to `/authorize` with PKCE, `resource=https://api.olauda.com/mcp`
   (RFC 8707; any other resource is `invalid_target`) and the scopes
   `groups:read` and optionally `groups:write`. The AS never answers an
   assistant with a code right away: it parks the request and shows the auth
   client's consent page (`/consent`), after the sign-in if the browser has
   none. The page shows the name the assistant chose together with the host
   its codes go to, which it cannot make up, and the account. A known
   assistant's logo appears only when that host is its own site, never for its
   name, an app's scheme or a loopback address. Reading is what connecting
   means; changes are a switch the user turns on, offered only when the
   assistant asked for them. Declining answers `access_denied`.
4. The consent is stored (`agent_grants`: user, client, redirect URI, `may_write`), and the
   code is issued. The code is not tied to the browser's AS session, so
   disconnecting an assistant never signs the browser out.
5. At `/token` the assistant gets a refresh token and an access token whose
   audience is the MCP endpoint and whose `scope` says what was granted, but
   no ID token. Every refresh reads the grant again, so a grant taken back is
   a refused refresh.

**Sessions.** An assistant's connection is a refresh token family like any
other, so starting and ending it reach the API as `sessionStarted` and
`sessionEnded` and every open settings screen updates. An assistant keeps one
session per user (connecting again replaces it), and a user has at most ten
assistants connected; they are counted apart from the apps' sessions, which
neither the session list nor its limit includes. Signing out everywhere and a
password change end assistants' sessions too; the grant then lapses, and the
assistant has to be connected again.

**What an assistant can do.** Its token opens `/mcp` and nothing else: every
other route pins the audience `https://api.olauda.com` and refuses it. The
endpoint serves MCP's Streamable HTTP transport without server-sent streams
(`GET` answers `405`): one JSON-RPC request per `POST`, answered with one JSON
response. The tools (`services/app/server/src/agents/tools.rs` and `tools/`)
are a fixed list. Reading: the user's groups, their members (by pseudonym),
subjects and the user's courses; tasks, one task with its files; class notes,
one note in full; the schedule with its period times, a day or up to two weeks
with that week's changes applied, holidays and the tasks due; holidays;
announcements; across all groups, what is ahead of the user (`get_agenda`) and
a search of tasks, notes and announcements. With `groups:write`: creating and
editing tasks (with their timing) and notes, checking off, pinning and
archiving tasks for the user, marking announcements read, choosing the user's
courses, and changing a lesson for one week (`change_lesson`) where the member
may manage schedule changes. Such a change reaches everyone who has the lesson,
so it is marked destructive for the assistant's client to ask first, and it is
refused where it would replace a change made for other courses. Taking one back
puts the lesson back as scheduled. Subjects are named in the user's language
(`agents::subject_names`, held to the app's translations by a test). Nothing
deletes tasks, notes or announcements, nothing uploads files, nothing reaches
the account, the security settings or other members, and the assistant acts in
each group as the member the user is, never with a superadmin's reach, through
the same services and permission checks as the app. A connection for reading
only is not shown the changing tools. Arguments a tool does not know are
refused, never ignored, so an assistant cannot report a change that did not
happen.

**Limits.** Beyond the user's permissions, the API paces each assistant per
user, since assistants share their makers' servers and addresses: 60 requests
at once and one a second after that, 30 changes at once and one every two
minutes after that (`agents::limits`). A refused change tells the assistant
when to try again.

**Disconnecting.** The app lists the connected assistants under Settings →
Security → AI Assistants (`GET /auth/agents`) and disconnects one
(`DELETE /auth/agents/{client_id}`), both forwarded to the AS's service API
(`/internal/agents`). The AS deletes the grant and revokes the session. The
API does not wait for the access token to expire: `identity::auth_events`
records every ended session in `ended_sessions` for 15 minutes, and the MCP
endpoint refuses tokens of those. Connecting and disconnecting are security
events (`agent:connected`, `agent:disconnected`).

**Browsers.** Assistants call the MCP endpoint and the AS from their own
servers. Neither sends CORS headers for other origins, so an MCP client
running in a browser page cannot connect.

## Origins, CORS and CSRF

| Service | CORS origins (credentials) | CSRF |
|---|---|---|
| API | `https://app.olauda.com`, `capacitor://localhost`, `https://localhost` | A changing request that carries cookies must come from the app's exact `Origin`. |
| AS | `capacitor://localhost`, `https://localhost` for `/token` and `/revoke` (no credentials) | The auth client's API, account actions included, only accepts requests from its own exact `Origin`. |

## App versions

Native apps send `X-Client-Platform` (`ios` or `android`) and
`X-Client-Version` with every request. A version is numbered by the day it
was built, `YYYY.MMDD.N` (the N-th build of that day): the Native Apps
workflow runs `services/app/client/scripts/bump-version.mjs` for every build and
commits the version to `package.json` and the iOS project, from which
Android derives its version code.

Superadmins set the oldest version each platform is served on the admin's
access page (`min_ios_version` and `min_android_version` in
`access_controls`), once a newer version is live in that platform's store.
Without a minimum every version is served, so nothing is turned away by the
calendar alone and a store review that takes longer than planned locks
nobody out. A minimum names a day and can be no newer than the newest version
the API was built with, and that newest version is always served, so a
minimum cannot lock out every app there is. The API keeps the minimums in
memory (`AppVersionGate` in `services/app/server/src/common/app_version.rs`),
loads them at start and replaces them on every change; it runs as one
instance. `GET /app-config` names the oldest version served on the asking
platform, or `null`. A request from an older version answers `426` with code
`CLIENT_OUTDATED`, and the app shows that it needs an update. The web app
sends neither header and is never refused.

## Auth client

The auth client (`services/auth/client/`) is a Vite app of its own, served by its own
container on the auth domain: sign-in, sign-up, the second factor, the
password reset, the error page of a request that cannot be answered, and the
pages of account actions. It
talks only to the AS, through the typed client of `src/api/schema.d.ts`,
generated from `services/auth/server/openapi.json`. The app's `/login` and `/register`
routes only leave for it.

Its sign-in and sign-up pages exist only for an authorization request. Opened
without one, from a bookmark or by typing the address, they send the browser to
the app's `/login` or `/register` (OpenID Connect's login initiated by a third
party), which starts a request at `/authorize`. The AS then answers a browser
it knows at once and shows any other the page again, now for the request. So
whether the browser is signed in stays the AS's decision, the auth client
never learns it, and no one signs in or up beside the session the app holds.

## Sessions and the API

Every session that starts or ends at the AS (a sign-in, a sign-out, a
revocation, a password reset, reuse detection) and every change of how an
account signs in is recorded as an event by a trigger, in the transaction
that made the change (`event_outbox`,
`services/auth/db/migrations/0007_event_outbox.sql`): `sessionStarted`,
`sessionEnded` or `signInMethodsChanged`, naming the account and the session.
The AS's outbox relay hands the events to the event broker, the Redis stream
`auth:events`; the API reads it with its consumer group `app`
(`services/app/server/src/identity/auth_events.rs`), ends the web sessions
among the ended ones and publishes the account's and the superadmin view's
live updates. Only the AS's broker user may add to the stream, so the API can
trust what it reads there without a signature. A lost event costs nothing
lasting: an ended web session still ends at its next refresh. How events
travel between services, and how a new one joins, is in
[event-architecture.md](event-architecture.md); the events are described in
`services/auth/server/asyncapi.json`.

## Superadmin views

The event log merges the AS's security events (sign-ins, credential changes)
with the API's own by the same keyset `(created_at, id)`: each page takes up
to a page from both sides (`/internal/events/search` on the AS), merges and
cuts. The background jobs list the AS's cleanup jobs and backup after the
API's (`/internal/background-jobs`).
