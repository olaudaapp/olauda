# Auth Architecture

The authorization server (AS, auth.olauda.com) owns who someone is and issues tokens. The API (api.olauda.com) owns what they may do and only verifies tokens. The web app signs in through the API as its backend for frontend, the native apps directly with PKCE. Caddy makes no auth decisions.

This holds the decisions and their reasons. Endpoints and shapes are in the servers' `openapi.json` and `asyncapi.json`.

## Ownership

- **AS:** email, password, second factors, passkeys, Google and Apple links, sessions (refresh token families), sign-in history, auth security events, all emails.
- **API:** everything else. `users.id` is the token's `sub`; the row is created by the first valid token with an unknown `sub` (`identity::users::admit`). `users.email` is a replica of the AS's address, copied when it says it changed, or when a token names another one. A token never writes it, as it outlives a change by up to five minutes. It isn't unique there, so a lagging copy refuses nobody. Deleting an account leaves a tombstone (`deleted_accounts`) that outlives any access token, so an older token can't bring the account back.

## Clients

| Client | Authenticates with | Redirects to |
|---|---|---|
| `olauda-api` (the web app's backend; also `client_credentials` for `/internal`) | `private_key_jwt` | `api.olauda.com/auth/callback` |
| `olauda-native` | PKCE | `app.olauda.com/app/callback`, debug builds `/app/debug/callback` |
| `agent-…` (AI assistants) | PKCE | what it registered |

The first two are fixed in code; another first-party client is a code change. No implicit, password or device grant.

## Tokens

- EdDSA (Ed25519) JWTs, access tokens per RFC 9068. Verifiers pin algorithm, issuer, audience and type (`common::tokens`).
- Access tokens live 5 minutes with the audience `https://api.olauda.com`; an assistant's has `https://api.olauda.com/mcp` and opens nothing else.
- Refresh tokens are opaque, stored hashed, and rotate on every use. A rotated one used again after a 30 second grace window revokes its family (`sid`).
- The API checks tokens against the cached JWKS and never asks the AS. A revoked session therefore ends for native apps within 5 minutes, when the AS refuses the refresh, and for the web at once, as the API deletes its own session row. Bans and deletions are the API's checks on every request.
- To rotate the signing key, put the new one first in `AUTH_SIGNING_KEYS` and keep the old one listed for at least the longest token lifetime.

## Signing in and out

**Web.** `/auth/login` on the API keeps state, nonce and verifier in a short-lived encrypted cookie and redirects to `/authorize`. The callback stores the tokens encrypted in `web_sessions` and sets `__Host-session` (host-only, `HttpOnly`, `SameSite=Lax`). An expired access token answers `401 AUTH_REQUIRED`; the app calls `/auth/refresh`, which rotates under a row lock, so parallel tabs refresh once.

**Native.** The system's browser for signing in (`ASWebAuthenticationSession`, Auth Tab) hands the callback link straight back, because the app's domain vouches for each build (`webcredentials`, `assetlinks.json`). Older systems fall back to universal and app links. The refresh token is in the keychain or keystore, the access token only in memory. After a sign-out the app asks with `prompt=login`, so the browser's AS session doesn't let the next person in.

**Apple** posts its answer cross-site, without our `SameSite=Lax` cookies, so the `POST` callback sends it on as a navigation to the `GET` one, which checks it like Google's.

**Signing out** on the web goes through the AS's `/logout`. Until the page has left, the app starts no sign-in of its own: the AS would still know the browser and sign it straight back in.

**Ending a session also ends the browser sign-in it came from** (trigger on `refresh_tokens`, migration `0005`). Otherwise a browser signed out from another device would get a new code at `/authorize` without anyone signing in.

**The auth client's pages exist only for an authorization request.** Opened without one, they send the browser to the app's `/login`, which starts one. So only the AS decides whether a browser is signed in.

## Account settings and actions

The app shows the settings. Changes that take no credential go through the API to `/internal`, naming user and session. The AS enforces recent authentication itself (`403 REAUTH_REQUIRED`).

Anything that takes a credential is an **account action** on the AS's pages: confirming who the user is, password, email address, two-factor authentication, recovery codes, passkey, Google, Apple.

- The app gets a link through the API. Its ticket is random, stored hashed, valid for 5 minutes and redeemable once, for a cookie bound to that action, user and session (30 minutes).
- **An action counts only in the owner's own browser:** the one the session was signed in with (`browser_sessions`), or one where the user confirmed on the action's page who they are. The link opens anywhere, so its owner could send it to somebody else, whose Google account, passkey or address would then open the owner's account. A recently confirmed session isn't enough, as that is the sender's. The AS decides this alone: the native apps open the browser they signed in with, so old versions are covered too.
- A change that adds a way into the account asks who the user is first, which renews the session's `authenticated_at`. The password is the exception, in any browser: it asks for the current one, or an emailed code for a first one.
- A new address counts once its code, mailed there, is entered. An address that already has an account is answered alike and gets a note instead. The old address is told, and reset codes and tokens issued for it end; sessions and sign-in methods stay.
- Only the outcome goes back, and only to the app's origin. The web opens the page in the same tab, never in a window (popup blockers), so an action interrupted by a confirmation has to be repeated by the user.

## AI assistants

The API is an MCP server at `https://api.olauda.com/mcp`, the AS its authorization server. The flow is the MCP specification's (RFC 9728, 8414, 7591, 8707), so an assistant needs only that address.

- **Registering** is open to anyone. Redirect URIs are HTTPS, loopback HTTP or an app's own scheme. A registration nobody connects is removed after a day.
- **Consent** is asked on every authorization. The page shows the name the assistant chose together with the host its codes go to, which it can't make up. A known logo appears only when that host is its own site. Reading comes with connecting; changing (`groups:write`) is a switch the user turns on.
- **The grant** (`agent_grants`) is read again on every refresh, so taking it back refuses the refresh. The code isn't tied to the browser's AS session, so disconnecting never signs the browser out.
- **Sessions** are refresh token families like any other, one per user and assistant, at most ten assistants, counted apart from the apps' sessions. Signing out everywhere and a password change end them too.
- **Disconnecting works at once:** ended sessions are kept in `ended_sessions` for 15 minutes, and `/mcp` refuses their tokens.
- **Tools** are a fixed list that goes through the app's services and permission checks. Nothing deletes, uploads, or reaches the account, security settings or other members. A read-only connection isn't shown the changing tools. Unknown arguments are refused, never ignored, so an assistant can't report a change that didn't happen. `change_lesson` reaches everyone with that lesson, so it is marked destructive and refuses to replace a change made for other courses.
- **Limits** are per assistant and user (`agents::limits`), since assistants share their makers' addresses.
- `/mcp` has no server-sent stream (`GET` answers `405`) and no CORS, so clients running in a browser page can't connect.

## Widgets

The native apps' Home Screen widgets fetch what they show themselves, while the app is closed. The app's session can't serve them: refresh tokens rotate, so an app and a widget refreshing at once would look like theft.

- They have a token of their own that opens only `/widgets/{kind}`, read-only. The app makes it up, registers it on every visit (`widget_tokens`, hashed) and hands it to the native side.
- It belongs to the session: signing out or revoking the session deletes it. It outlives an access token and also a sign-in that merely ran out, for 30 days after the last visit like notifications, so widgets last through school holidays.
- On a `401` the widget forgets the token and keeps showing what it knows until that runs out.

## CSRF and CORS

A changing request with cookies must come from the exact `Origin`: the app's for the API, its own for the AS. The API allows credentials from the app and the Capacitor origins; the AS allows the Capacitor origins on `/token` and `/revoke` only, without credentials.

## App versions

Native apps send `X-Client-Platform` and `X-Client-Version` (`YYYY.MMDD.N`, numbered by CI). A version below its platform's minimum gets `426 CLIENT_OUTDATED` for every request, which tells it to update.

Superadmins set the minimum once a newer version is live in that store. Nothing expires by the calendar, as a slow store review would lock everyone out, and the newest version the API was built with is always served. The minimums live in memory (`AppVersionGate`), as the API runs as one instance.

The apps also name platform and version to the AS with every token request, and it keeps them with the session for superadmins to see. They are form parameters there, not headers: a header would take a CORS preflight, which an older AS refuses, so rolling the AS back would lock the newest apps out. An unknown parameter is ignored (RFC 6749). It is only the app's word: show it, never decide by it. Whether a session is an app at all comes from its `client_id`.

## Between the servers

Triggers record every session that starts or ends and every change of how an account signs in or of its address (`sessionStarted`, `sessionEnded`, `signInMethodsChanged`, `emailChanged`), so no code path can forget one. The API ends the web sessions among them, copies changed addresses and publishes live updates (`auth_events`). See [event-architecture.md](event-architecture.md).

Superadmin views merge the AS's data through `/internal`, page by page with the same keyset `(created_at, id)`.
