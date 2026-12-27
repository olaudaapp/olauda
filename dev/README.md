# Local stack

The whole of Olauda on your computer with one command:

```
node dev
```

It starts Postgres 18 with pg_cron, Redis, both servers and both web apps, fills the databases with made-up groups and opens nothing to the network. It needs Node 22+, pnpm and Rust; on Windows, Rust and the servers live in WSL (Ubuntu or Debian). The first start downloads Postgres, Redis, Node and OpenSSL headers into `~/.olauda-dev` without root and compiles for about two minutes.

Every account has the password `olauda-dev-123`, such as `jonas@olauda.test`. Commands are in `node dev --help`.

## Dev tools

The **Dev** button on every page, or Alt+D:

- sign in as anyone with one click: owner, moderator, muted, banned, superadmin, someone without a group …
- change your role, mute yourself, become superadmin
- have a classmate add a task or cancel a lesson, to see live updates
- read every email the servers send
- make Hetzner, Gemini, Cloudinary, Resend and others slow, broken or unreachable
- decide whether there are holidays today
- change this browser's clock and connection, and answer file pickers with a sample photo

## How it works

- `seed/` holds the start data. It is relative to now and otherwise the same on every reset, links included. After changing it, `node dev reset` is enough.
- `backend/outside/` stands in for every outside service. The servers run unmodified; `OUTSIDE_SERVICES_URL` points the API there.
- The servers never read a `.env` here, so nothing local can reach a real service. To use a real Gemini or Google sign-in key, put `GEMINI_API_KEY`, `GOOGLE_OAUTH_CLIENT_ID` or `GOOGLE_OAUTH_CLIENT_SECRET` into `dev/.env`.
- `client/serve.mjs` adds the dev tools to Vite's pages. The clients don't know them, so no build can contain them.

## Checks

`node dev test` checks a running stack: every persona signs in, admin pages have data, files load, saving works, events arrive. It leaves a few tasks and notes behind; `node dev reset` removes them. `pnpm test` in this folder checks the start data itself.

Changed a query? With the stack running, `node dev prepare` updates `.sqlx` on production's Postgres version.
