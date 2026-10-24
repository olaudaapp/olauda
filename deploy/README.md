# Deployment

Olauda runs on one server as four Docker Compose stacks. Everything about
them is in this directory: which images run, how they are configured, which
networks connect them, and the script the server deploys them with. GitHub
Actions builds the images and deploys over SSH; the server builds nothing.
Only environment-specific values live on the server: secrets and domains.

| Stack | Directory | Runs | Deployed by |
|---|---|---|---|
| proxy | `proxy/` | Caddy: TLS and routing for every domain | `deploy-proxy.yaml` |
| database | `database/` | The API's Postgres (`app/db/`) and the authorization server's (`auth/db/`), each with pg_cron and a daily encrypted backup | `deploy-database.yaml`, after approval |
| converter | `converter/` | Gotenberg (LibreOffice) | `deploy-converter.yaml` |
| platform | `platform/` | API server and web app (`app/`), authorization server and auth client (`auth/`), homepage, GeoIP service | `deploy-platform.yaml` |

Stacks follow what has to stay apart, not one per service. The proxy is the
only thing the internet reaches, the database must not restart with every
release, and the converter opens untrusted documents. The platform's
services hold no state, ship from this repository and are released together;
a deployment still replaces only the services whose image or configuration
changed, so a homepage change never restarts the API.

## How a deployment works

1. A push to `main` changes files a stack depends on.
2. The stack's workflow runs CI where there is code to check, then builds the
   changed images (`build-image.yaml`) and tags each one `sha-<commit>`.
   Tags never move, so a deployment always names exactly the builds it runs.
3. `deploy-stack.yaml` connects to the server as `deploy` and sends the
   stack's directory along with the new tags. The key may run nothing but
   `olauda deploy` (`host/olauda`).
4. On the server, `olauda deploy` puts the files in
   `/srv/olauda/<stack>/`, records the tags in `images.env`, pulls the images
   with the workflow's own short-lived token and runs `docker compose up
   --wait`, which replaces only the containers whose image or configuration
   changed and waits until each one is healthy. A service that does not get
   healthy fails the workflow.

The platform stack deploys once per push, with every image the push changed.
The database stack restarts Postgres, so its deployment waits for an
approval in the GitHub environment `database`.

While a service restarts, Caddy holds its requests for up to 30 seconds
instead of failing them, so a deployment shows as a short delay at most.

## On the server

```
/srv/olauda/<stack>/
  compose.yaml, …   deployed by GitHub Actions; never edit, the next deployment overwrites them
  .env              secrets and domains, written by hand (mode 600)
  images.env        the image tags running, written by deployments
```

`olauda` (installed by `host/bootstrap.sh`) runs Compose with the right
project, files and variables:

```bash
olauda up platform                          # apply an edited .env
olauda compose platform ps                  # any docker compose command
olauda compose platform logs -f app-server  # follow the API's log
olauda compose database exec postgres psql -U postgres
olauda compose platform restart homepage
```

## Logs

Every service writes to stdout and stderr, and Docker hands that to the
systemd journal of the server (`log-driver: journald` in
`/etc/docker/daemon.json`). The journal keeps it for 28 days, or up to 1 GB
(`/etc/systemd/journald.conf.d/olauda.conf`), whichever ends first. The
journal belongs to the server, not to a container, so a deployment that
recreates a container keeps its logs.

The API and the authorization server write JSON, one event per line. The other services keep the
formats they ship with.

```bash
journalctl -f CONTAINER_NAME=olauda-platform-app-server-1      # follow one service live
journalctl CONTAINER_NAME=olauda-proxy-caddy-1 --since "2 hours ago"
journalctl CONTAINER_NAME=olauda-platform-app-server-1 -o cat | jq  # the API's JSON, with jq installed
journalctl --disk-usage                                         # what the journal holds now
olauda compose platform logs -f app-server                      # the same, through Compose
```

The container names follow `olauda-<stack>-<service>-1`.

**Moving an existing server.** A container keeps the log driver it was
created with, so a server whose containers started before this change keeps
their `json-file` logs until each is recreated. Run `bootstrap.sh` as above,
then recreate each stack once. The database stack needs approval, and the
database restarts, so it can wait until its next change:

```bash
olauda compose proxy up --detach --force-recreate
olauda compose converter up --detach --force-recreate
olauda compose platform up --detach --force-recreate
```

Until then `docker logs` still reads the old files, and they go with the
containers.

## Networks

- `olauda-proxy` (created by the proxy stack): Caddy and the platform
  services with a domain (`app-server`, `app-client`, `auth-server`, `auth-client`, `homepage`),
  under the aliases the Caddyfile names. Nothing else is on it, so Caddy reaches neither the
  database nor Gotenberg.
- `olauda-database` (created by the database stack, internal): Postgres, its
  backup and the API server. The backup also joins its stack's own network, which
  reaches the internet, to upload to the bucket.
- `olauda-auth-database` (created by the database stack, internal): the
  authorization server's Postgres, its backup and the authorization server.
  The API is not on it: it reaches accounts and credentials only through
  the authorization server's service API.
- `olauda-converter` (created by the converter stack, internal): Gotenberg
  and the API server, which sends it documents.
- The platform stack's own network, which reaches the internet: the API
  server, the authorization server, the homepage and the GeoIP service. The API
  calls the authorization server's token endpoint and service API
  (`/internal`) on it, and the authorization server tells the API about
  sessions that started or ended (the API's `/internal/auth-notices`);
  Caddy answers `/internal` from the internet with 404 on both domains.
  The web app and the auth client are static and join only the proxy network.

Only Caddy publishes ports (80 and 443). The other stacks must exist before
the platform stack, which joins their networks.

Gotenberg is a stack of its own because LibreOffice opens documents any
member uploaded. A document can link remote images or data that LibreOffice
would fetch while converting, from internal services (SSRF) or anywhere.
Gotenberg itself refuses every such fetch
(`--libreoffice-deny-private-ips`, `--libreoffice-deny-public-ips`), runs
without Chromium, without the routes that download from or send to given
URLs, without Linux capabilities and with bounded memory and processes. Its
own stack keeps it off the database network and away from the platform's
secrets.

The server takes the client's address from the first `X-Forwarded-For`
entry, which Caddy sets to the address it sees and never takes from the
client. If a CDN or another proxy is ever put in front of Caddy, its address
ranges have to be listed as `trusted_proxies` in the Caddyfile, or every
request appears to come from that proxy.

## Configuration

### GitHub

Repository → Settings → Environments: create `production` and `database`.
In both, limit deployments to the branch `main` and add the secret
`DEPLOY_SSH_KEY`, the private half of the deploy key. In `database`, also add
yourself as required reviewer, so no push restarts the database unseen.

Repository → Settings → Secrets and variables → Actions → Variables:

| Variable | Value |
|---|---|
| `DEPLOY_HOST` | The server's address, such as `91.98.235.207` |
| `DEPLOY_SSH_KNOWN_HOSTS` | The server's host key line, from `ssh-keyscan -t ed25519 <host>`, checked against the server (see below) |
| `VITE_API_URL` | The API's address, baked into the web app |
| `VITE_HOMEPAGE_URL` | The homepage's address, baked into the web app and the auth client |
| `VITE_APP_URL` | The web app's address, such as `https://app.olauda.com` |
| `VITE_AUTH_URL` | The authorization server's address, such as `https://auth.olauda.com` |
| `APPLE_TEAM_ID` | The Apple Developer team of the iOS app, such as `ABCDE12345`; the app's domain then serves `apple-app-site-association` |
| `ANDROID_CERT_SHA256` | The SHA-256 fingerprints of the Android app's signing certificates (Play's app signing key, and the upload key for builds installed directly), comma-separated; the app's domain then serves `assetlinks.json` |

The deploy key is a dedicated key pair, used for nothing else:

```bash
ssh-keygen -t ed25519 -N '' -C github-actions-deploy -f olauda-deploy
```

`olauda-deploy` goes into `DEPLOY_SSH_KEY`, `olauda-deploy.pub` to
`bootstrap.sh`. Whoever holds the key can deploy any Compose file, which is
as good as root on the server; hence the environments limited to `main`.

To check the host key from `ssh-keyscan`, compare its fingerprint
(`ssh-keygen -lf <(ssh-keyscan -t ed25519 <host>)`) with the server's own
(`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`, run on the server).

### Server

Each stack's `.env` holds the variables its `compose.yaml` reads. Those
marked `:?` in the file are required; the image tags are filled in by the
deployments.

**proxy**

| Variable | Value |
|---|---|
| `ACME_EMAIL` | Where Let's Encrypt writes about expiring or revoked certificates |
| `API_DOMAIN` | The server's domain, the host of `VITE_API_URL` |
| `APP_DOMAIN` | The web app's domain, such as `app.olauda.com` |
| `AUTH_DOMAIN` | The authorization server's and auth client's domain, such as `auth.olauda.com` |
| `HOMEPAGE_DOMAINS` | The homepage's domains, comma-separated, in single quotes: `'olauda.com, www.olauda.com'` |

Every domain needs a DNS record pointing to the server before the proxy
starts, or its certificate cannot be issued; list only domains that have one.

**database**

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | Random and URL-safe, for example `openssl rand -hex 32` |
| `BACKUP_S3_PROVIDER` | rclone's name for the provider: `Cloudflare` for R2, `Hetzner`, `AWS`; `Other` by default |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET` | The bucket's S3 endpoint, region (`auto` for R2) and name; for R2 the endpoint is `https://<account-id>.eu.r2.cloudflarestorage.com` for a bucket in the EU jurisdiction |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | A key that may write and delete in that bucket only |
| `BACKUP_ENCRYPTION_PASSPHRASE` | Random and long; keep a copy outside the server, as no backup can be read without it |
| `BACKUP_TIME`, `BACKUP_RETENTION_DAYS`, `BACKUP_S3_PREFIX` | Optional: `03:00` UTC, `28` days and `olauda` by default |
| `AUTH_POSTGRES_PASSWORD` | The authorization server's database, random like `POSTGRES_PASSWORD` and different from it |
| `AUTH_BACKUP_S3_BUCKET` | A bucket of its own for the authorization server's backups, at the same endpoint |
| `AUTH_BACKUP_S3_ACCESS_KEY_ID`, `AUTH_BACKUP_S3_SECRET_ACCESS_KEY` | A key that may write and delete in that bucket only |
| `AUTH_BACKUP_ENCRYPTION_PASSPHRASE` | A passphrase of its own; keep a copy outside the server |
| `AUTH_BACKUP_TIME`, `AUTH_BACKUP_S3_PREFIX` | Optional: `03:30` UTC and `olauda-auth` by default |

Set the bucket to keep a deleted file's prior version for 28 days (in
Backblaze B2: Lifecycle Settings, "Keep prior versions for this number of
days"). A deleted backup can then still be recovered for four more weeks,
even if the key on the server is misused, and is gone for good after eight
weeks in all.

**converter** needs no variables.

**platform**

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgres://postgres:<POSTGRES_PASSWORD>@olauda-postgres:5432/postgres` |
| `AUTH_DATABASE_URL` | `postgres://postgres:<AUTH_POSTGRES_PASSWORD>@olauda-auth-postgres:5432/postgres` |
| `APP_ORIGIN`, `API_ORIGIN`, `AUTH_ISSUER` | `https://app.olauda.com`, `https://api.olauda.com`, `https://auth.olauda.com` |
| `WEBAUTHN_RP_ID` | `olauda.com`, for good: passkeys are bound to it |
| `MAXMIND_LICENSE_KEY` | For the GeoIP service |
| Every other required variable | As `app/server/.env.example` (the API) and `auth/server/.env.example` (the authorization server) describe them |

Values are written as `NAME=value`, one per line. A value with spaces, `#`
or `$` goes in single quotes: `EMAIL_FROM='Olauda <noreply@olauda.com>'`.
After editing a `.env`, `olauda up <stack>` applies it.

## Native apps

**Native Apps** (`.github/workflows/native-apps.yaml`) builds both apps on
every push that changes `app/client/`, and on demand: a debug APK to install
directly, a signed App Bundle for the Play Store once the upload key is set
up, and an unsigned iOS build that shows the project compiles.

- Every build first numbers the next version, `YYYY.MMDD.N` for the N-th
  build of the day (`app/client/scripts/bump-version.mjs`), and commits it to
  `main` as `github-actions[bot]`: `version` in `app/client/package.json`
  and `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in the iOS project;
  Android derives its version name and code from `package.json` (2026.1024.3
  is code 26102403). The version is what the app sends as `X-Client-Version`.
  The API serves a version for 30 days after it was built, and always the
  newest one it was built with, so upload a build to the stores at least
  every three weeks. Never set a version by hand.
- The bot's commit starts no other workflow; the API, which reads the newest
  version from `app/client/package.json`, picks it up with its next
  deployment.
- The Android upload key, made once and kept outside the repository:

  ```bash
  keytool -genkeypair -v -keystore olauda-upload.jks -alias olauda-upload \
    -keyalg RSA -keysize 4096 -validity 10000
  base64 -w0 olauda-upload.jks   # the value of ANDROID_UPLOAD_KEYSTORE_BASE64
  ```

  Repository → Settings → Secrets and variables → Actions → Secrets:
  `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS` (`olauda-upload`), `ANDROID_KEY_PASSWORD`. Google
  Play's app signing re-signs what is uploaded with its own key.
- The variables `ANDROID_CERT_SHA256` and `APPLE_TEAM_ID` (see
  [GitHub](#github)) let the app's domain vouch for the apps, so sign-ins
  return into them. Both need a deployment of the platform stack to take
  effect.

## Moving to the domain-first layout

A one-time note for the server that ran the stacks before the repository was
split by domain. The images are named after their domain and part now
(`olauda-app-server`, `olauda-app-client`, `olauda-auth-server`,
`olauda-auth-client`, `olauda-homepage-client`, `olauda-geoip-server`,
`olauda-app-db`, `olauda-auth-db` and their backups), and so are the platform
stack's services and image tag variables. The first deployment of each stack
after the move builds every image, as every file moved; the variables of the
old names stay in `images.env` without effect and may be deleted.

The database stack keeps its service names (`postgres`, `auth-postgres`) and
network aliases, which the platform's `.env` names in `DATABASE_URL` and
`AUTH_DATABASE_URL`. The platform's services with a domain answer to their
old aliases as well (`olauda-server`, `olauda-login`, …) until the proxy's
Caddyfile names the new ones, since the proxy and the platform deploy
independently.

## Setting up a new server

1. Point the domains' DNS records to the server. In the Hetzner Cloud
   Console, give the server a firewall that lets in only TCP 22, 80 and 443
   and UDP 443. Docker bypasses a firewall on the server itself (`ufw`).
2. Configure GitHub as above.
3. Copy `deploy/host` to the server and run it as root:

   ```bash
   ssh root@<host> mkdir -p /root/olauda-host
   scp deploy/host/bootstrap.sh deploy/host/olauda root@<host>:/root/olauda-host/
   ssh root@<host> "bash /root/olauda-host/bootstrap.sh '$(cat olauda-deploy.pub)'"
   ```

   It installs Docker if it is missing, sends container logs to the journal
   for 28 days (see [Logs](#logs)), turns on automatic security updates,
   creates the `deploy` user with the key, and creates `/srv/olauda/<stack>/`
   with an empty `.env` each. Run it again whenever `deploy/host` changes; it
   keeps every `.env`.
4. Fill in each stack's `.env` (`nano /srv/olauda/<stack>/.env`).
5. Run **Deploy Proxy Stack**, **Deploy Database Stack** (approve it),
   **Deploy Converter Stack**, then **Deploy Platform Stack** in GitHub
   Actions (Run workflow). The first platform deployment builds every image.
   On its first start, the API migrates the empty database, which also
   schedules the cleanup jobs.

## Moving from Coolify

A one-time move for the server that ran the stacks in Coolify. Coolify's
stacks claim the same network names and its proxy holds ports 80 and 443, so
they stop before the new ones start. The data moves through a dump; plan
about a quarter of an hour without the app.

Before:

1. Configure GitHub as above and run `bootstrap.sh`.
2. Copy every variable of Coolify's three resources into the `.env` of the
   matching stack (Coolify's `app` stack is now `platform`), and fill in the
   proxy's `.env`. Leave out the variables ending in `_IMAGE_TAG`: the
   deployments below build every image. The images Coolify ran cannot be
   reused, as once its resources are deleted they are unused, and the first
   deployment removes unused images older than a week.

The move:

3. In Coolify, stop the app stack, so nothing writes to the database anymore.
4. Dump the database. The container's name is in `docker ps`:

   ```bash
   docker exec <coolify-postgres-container> pg_dump -U postgres --format=custom postgres > /root/olauda.dump
   ```

5. In Coolify, delete the app, converter and database resources, without
   deleting their volumes, so the old data stays until the move is checked.
   Then stop Coolify and its proxy, for good, so they do not come back when
   Docker restarts:

   ```bash
   coolify=$(docker ps --all --quiet --filter name=coolify)
   docker update --restart=no $coolify && docker stop $coolify
   ```

6. Run **Deploy Proxy Stack**, **Deploy Database Stack** and **Deploy
   Converter Stack**, the database one approved.
7. Load the dump into the new database:

   ```bash
   olauda compose database exec -T postgres pg_restore -U postgres --dbname=postgres --no-owner < /root/olauda.dump
   olauda compose database exec postgres psql -U postgres -c "SELECT count(*) FROM users;"
   ```

8. Run **Deploy Platform Stack**, which builds every image and takes a while.
   Check sign-in, a task with
   files and the superadmin overview, whose cleanup page should show no
   backlog after the first backup.

After:

9. Remove Coolify and what is left of the old stacks: its containers,
   volumes and network, `/data/coolify`, and the key Coolify added to
   `/root/.ssh/authorized_keys`. Then delete `/root/olauda.dump`, which holds
   every account unencrypted.
10. Delete the GitHub secret `COOLIFY_TOKEN` and the variables `COOLIFY_URL`,
    `COOLIFY_APP_STACK_UUID`, `COOLIFY_DATABASE_STACK_UUID` and
    `COOLIFY_CONVERTER_STACK_UUID`.

## Rolling back

Every image stays in GHCR under its commit's tag. To go back, set the tag in
`/srv/olauda/<stack>/images.env` to an earlier `sha-<commit>` and run
`olauda up <stack>`. Unused images built in the last week stay on the
server; an older one needs a `docker login ghcr.io` with a GitHub token that
may read packages. The next deployment of the stack keeps that tag for every image it
does not build anew. A rollback of the server does not undo its database
migrations.
