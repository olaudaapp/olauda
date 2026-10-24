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
(token claims, key handling, `ErrorCode`, the service API's types); the API's
copies are tested against the authorization server's `openapi.json`.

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

`olauda-api` uses two grants: `authorization_code` (+ `refresh_token`) as the
web app's BFF, and `client_credentials` for service calls to the AS's internal
API (scope `accounts`). `olauda-native` uses `authorization_code` with PKCE
(S256) and `refresh_token`. No implicit, password or device grant exists.

## Tokens

Every token is a JWT signed with EdDSA (Ed25519). Verifiers pin the algorithm,
the issuer, the audience and the type.

| Token | `typ` | `aud` | Lifetime | Claims |
|---|---|---|---|---|
| Access token (RFC 9068) | `at+jwt` | `https://api.olauda.com` | 5 minutes | `iss sub aud exp iat jti client_id sid email auth_time` |
| Service token | `at+jwt` | `https://auth.olauda.com` | 5 minutes | `iss sub=client_id aud exp iat jti client_id scope` |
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
| `GET /.well-known/jwks.json` | Public signing keys |
| `GET /authorize` | Authorization code with PKCE; sends the browser to the auth client when no AS session exists, or to its sign-up for `prompt=create` |
| `GET /authorize/resume` | Answers a parked request once the auth client signed the user in |
| `POST /token` | `authorization_code`, `refresh_token`, `client_credentials` |
| `POST /revoke` | RFC 7009, refresh tokens |
| `GET /userinfo` | OIDC userinfo for an access token |
| `GET /logout` | OIDC RP-initiated logout (`end_session_endpoint`) |
| `/auth/*` | JSON API of the auth client (same origin only), and the start and callback of Google and Apple |
| `/auth/account-action*` | The pages of account actions: opening one with its ticket, and the steps it takes (same origin only) |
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
enters for them (a password, a code, a passkey, Google or Apple) reaches only
the AS. The app shows the state and takes the changes that need no such entry
(signing out devices, removing a passkey or the password, turning off
two-factor authentication, unlinking Google or Apple, deleting the account);
the API forwards them to the AS's internal API with a service token, naming
the user and session. The AS enforces recent authentication itself, from the session's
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
return address off the app's origin. The web app opens the page in a window of
its own from the click that asked for it; the page posts the outcome to that
window (`postMessage` to the app's origin, checked against the AS's origin
there) and closes. If the browser blocks the window, the app goes there
itself and the page returns to the app's address with `accountAction` and
`outcome` in the query. The native apps open it like a sign-in and get the
outcome back in their callback link. Every change of how an account signs in
(a password, a passkey, a Google or Apple link, two-factor authentication,
recovery codes) is announced by triggers like a session change
(`services/auth/db/migrations/0006_account_actions.sql`), so every open screen
of the account updates. Passkeys are only ever entered at the AS, so it
accepts WebAuthn ceremonies from its own origin alone.

**Google and Apple.** Both are OpenID Connect providers the AS signs in with
by the authorization code flow, at the auth client and on the pages of
account actions; the app, the API and the native apps never talk to them. A
signed, short-lived state cookie carries the state, the nonce, the provider
and why the user went (a sign-in, or confirming or linking on an account
action), so only the browser that started a round trip can complete it, and
only at that provider's callback. The ID token comes straight from the
provider's token endpoint, so the AS checks its issuer, audience, nonce,
expiry and verified email, not its signature (OpenID Connect Core 3.1.3.7).
An identity signs in to the account it is linked to; one that is not linked
yet is linked to the account with its email, since both providers verified
the address and accounts here cannot change theirs. Anything else asks the
user to accept the terms and creates an account. Signing in with either
still asks for the account's second factor.

Apple differs in three ways. It takes no fixed client secret: the AS signs
one for each call (ES256, with the key of `APPLE_SIGN_IN_PRIVATE_KEY`). It
posts its answer from its own origin (`response_mode=form_post`), which
carries none of the AS's `SameSite=Lax` cookies; `POST /auth/apple/callback`
reads none and changes nothing, but sends the browser on to
`GET /auth/apple/callback` with the answer in the query, where the state
cookie comes along as for Google. And it asks for its refresh token to be
revoked when a link or the account ends, so the AS keeps it sealed with the
link (`oauth_accounts.encrypted_refresh_token`) and revokes it at Apple once
an unlink or a deletion is committed. Someone who hides their address from
Olauda gets one of Apple's relay addresses as their account's email; Apple
forwards the AS's emails there only from the senders registered with it
(`deploy/README.md`, Sign in with Apple).

## Origins, CORS and CSRF

| Service | CORS origins (credentials) | CSRF |
|---|---|---|
| API | `https://app.olauda.com`, `capacitor://localhost`, `https://localhost` | A changing request that carries cookies must come from the app's exact `Origin`. |
| AS | `capacitor://localhost`, `https://localhost` for `/token` and `/revoke` (no credentials) | The auth client's API, account actions included, only accepts requests from its own exact `Origin`. Apple's posted answer is the exception: it reads no cookie and only redirects. |

## App versions

Native apps send `X-Client-Platform` (`ios` or `android`) and
`X-Client-Version` with every request. A version is numbered by the day it
was built, `YYYY.MMDD.N` (the N-th build of that day): the Native Apps
workflow runs `services/app/client/scripts/bump-version.mjs` for every build and
commits the version to `package.json` and the iOS project, from which
Android derives its version code. The API reads a version's age off its
number and serves it for 30 days (`MAX_AGE_DAYS` in
`services/app/server/src/common/app_version.rs`), and always serves the newest version
it was built with, so a pause between releases cannot lock everyone out.
`GET /app-config` names the oldest version served today. A request from an
older version answers `426` with code `CLIENT_OUTDATED`, and the app shows
that it needs an update. The web app sends neither header and is never
refused. Since a version expires 30 days after it was built, a store release
has to follow at least every three weeks.

## Auth client

The auth client (`services/auth/client/`) is a Vite app of its own, served by its own
container on the auth domain: sign-in, sign-up, the second factor, the
password reset, the error page of a request that cannot be answered, and the
pages of account actions. It
talks only to the AS, through the typed client of `src/api/schema.d.ts`,
generated from `services/auth/server/openapi.json`. The app's `/login` and `/register`
routes only leave for it.

## Sessions and the API

Every session that starts or ends at the AS (a sign-in, a sign-out, a
revocation, a password reset, reuse detection) is announced by a trigger on
`refresh_tokens` once its transaction commits. The AS collects the
announcements for a moment and sends them to the API's
`POST /internal/auth-notices` as a JWT signed with its token key, with its own
`typ` (`session-notice+jwt`) so it can never pass for an access token. The API
verifies it against the JWKS, ends the web sessions among the ended ones and
publishes the account's and the superadmin view's live updates. A lost notice
costs nothing lasting: an ended web session still ends at its next refresh.

## Superadmin views

The event log merges the AS's security events (sign-ins, credential changes)
with the API's own by the same keyset `(created_at, id)`: each page takes up
to a page from both sides (`/internal/events/search` on the AS), merges and
cuts. The background jobs list the AS's cleanup jobs and backup after the
API's (`/internal/background-jobs`).
