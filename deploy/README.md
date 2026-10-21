# Deployment

Olauda runs as three Docker Compose stacks, each a Coolify resource of its
own. Everything about them is in this directory: which images run, how they
are configured, which networks connect them. Coolify builds nothing; it pulls
the images GitHub Actions built and starts them as the Compose file says.
Only environment-specific values live in Coolify: secrets and domains.

| Stack | File | Runs | Deployed by |
|---|---|---|---|
| database | `database.compose.yaml` | Postgres with pg_cron, daily encrypted backup | `deploy-database.yaml`, after approval |
| converter | `converter.compose.yaml` | Gotenberg (LibreOffice) | `deploy-converter.yaml` |
| app | `app.compose.yaml` | API server, web app, homepage, GeoIP service | `deploy-app.yaml` |

## How a deployment works

1. A push to `main` changes files a stack depends on.
2. The stack's workflow runs CI where there is code to check, then builds the
   changed images (`build-image.yaml`) and tags each one `sha-<commit>`.
   Tags never move, so a deployment always names exactly the builds it runs.
3. `deploy-stack.yaml` writes the new tags into the stack's variables in
   Coolify (`SERVER_IMAGE_TAG`, …) through its API, starts a deployment and
   waits for its result, so a failed deployment fails the workflow.
4. Coolify pulls the Compose file at that commit and runs
   `docker compose up -d`, which replaces only the containers whose image
   or configuration changed.

The app stack deploys once per push, with every image the push changed.
The database stack restarts Postgres, so its deployment waits for an
approval in the GitHub environment `database`.

## Networks

Coolify attaches every service of a stack to every network the stack
declares, and to a network of the stack's own that reaches the internet. So
isolation happens between stacks, not within one:

- `olauda-database` (created by the database stack): Postgres, its backup
  and the app stack. Gotenberg is not on it.
- `olauda-converter` (created by the converter stack): Gotenberg and the app
  stack, whose server sends it documents.

Gotenberg is a stack of its own because LibreOffice opens documents any
member uploaded. A document can link remote images or data that LibreOffice
would fetch while converting, from internal services (SSRF) or anywhere.
Gotenberg itself refuses every such fetch
(`--libreoffice-deny-private-ips`, `--libreoffice-deny-public-ips`), runs
without Chromium, without the routes that download from or send to given
URLs, without Linux capabilities and with bounded memory and processes. Its
own stack keeps it off the database network and away from the app's secrets.

The app stack is deployed last, because it joins both networks.

Coolify sets no `traefik.docker.network` label of its own, and its proxy
reaches a service only on the stack's own network. A service on further
networks (the server on both shared ones) would leave the proxy to pick one
at random, so every service with a domain names the stack's network itself:
`traefik.docker.network=${COOLIFY_RESOURCE_UUID}`. No service declares the
Compose `default` network, which the proxy does not join either.

## Configuration

### GitHub

Repository → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `COOLIFY_TOKEN` | A Coolify API token with the `read`, `write` and `deploy` permissions, created by a team admin |
| Variable | `COOLIFY_URL` | Coolify's address, such as `https://coolify.example.com` |
| Variable | `COOLIFY_APP_STACK_UUID` | The app stack's UUID in Coolify |
| Variable | `COOLIFY_DATABASE_STACK_UUID` | The database stack's UUID |
| Variable | `COOLIFY_CONVERTER_STACK_UUID` | The converter stack's UUID |
| Variable | `VITE_API_URL` | The API's address, baked into the web app |
| Variable | `VITE_HOMEPAGE_URL` | The homepage's address, baked into the web app |

Repository → Settings → Environments: create `database` with yourself as
required reviewer, so no push restarts the database unseen.

### Coolify

Each stack is a resource of type **Docker Compose** from this repository,
branch `main`, with the Compose file as its location (for example
`/deploy/app.compose.yaml`). Turn **Auto Deploy** off: the workflows deploy
after CI has passed. The server pulls from GHCR with the credentials it uses
today; private images need a `docker login ghcr.io` with a token that may
read packages.

Coolify lists every `${VARIABLE}` of a Compose file under the resource's
environment variables. Those marked `:?` in the file are required; the image
tags are filled in by the workflows.

**database**

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | Random and URL-safe, for example `openssl rand -hex 32` |
| `BACKUP_S3_PROVIDER` | rclone's name for the provider: `Cloudflare` for R2, `Hetzner`, `AWS`; `Other` by default |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET` | The bucket's S3 endpoint, region (`auto` for R2) and name; for R2 the endpoint is `https://<account-id>.eu.r2.cloudflarestorage.com` for a bucket in the EU jurisdiction |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | A key that may write and delete in that bucket only |
| `BACKUP_ENCRYPTION_PASSPHRASE` | Random and long; keep a copy outside the server, as no backup can be read without it |
| `BACKUP_TIME`, `BACKUP_RETENTION_DAYS`, `BACKUP_S3_PREFIX` | Optional: `03:00` UTC, `28` days and `olauda` by default |

Set the bucket to keep a deleted file's prior version for 28 days (in
Backblaze B2: Lifecycle Settings, "Keep prior versions for this number of
days"). A deleted backup can then still be recovered for four more weeks,
even if the key on the server is misused, and is gone for good after eight
weeks in all.

**converter** needs no variables.

**app**

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgres://postgres:<POSTGRES_PASSWORD>@olauda-postgres:5432/postgres` |
| `MAXMIND_LICENSE_KEY` | For the GeoIP service |
| Every other required variable | As the server's `.env.example` describes them |

In the app stack, turn off **Escape special characters in labels**. Coolify
otherwise doubles every `$` in a label, and the label that tells the proxy
which network to use (see Networks) keeps `${COOLIFY_RESOURCE_UUID}` as text
instead of the stack's network.

Domains, per service of the app stack, with the port the service listens on:
`server` on 3000, `app` on 80, `homepage` on 3001. `geoip-service` gets no
domain; only the server calls it.

## Setting up a new environment

1. Configure GitHub as above.
2. Create the three Coolify resources with their variables.
3. Run **Deploy Database Stack**, then **Deploy Converter Stack**, then
   **Deploy App Stack** in GitHub Actions (Run workflow). The first app
   deployment builds every image. On its first start, the server migrates
   the empty database, which also schedules the cleanup jobs.

## Moving from separate resources

A one-time move for an environment whose database and services were set up
by hand as separate Coolify resources. The data moves through a dump, so the
new database starts on a clean volume. Plan a few minutes without the app.

1. Configure GitHub and create the three resources as above.
2. Run **Deploy Database Stack** and **Deploy Converter Stack**.
3. Stop the old server resource, so nothing writes to the database anymore.
4. On the server's terminal, copy the data over. The container names are in
   `docker ps`:

   ```bash
   docker exec <old-database-container> pg_dump -U postgres --format=custom postgres > /root/olauda.dump
   docker exec -i <new-postgres-container> pg_restore -U postgres --dbname=postgres --no-owner < /root/olauda.dump
   docker exec <new-postgres-container> psql -U postgres -c "SELECT count(*) FROM users;"
   ```

5. Run **Deploy App Stack**. Check sign-in, a task with files and the
   superadmin overview, whose cleanup page should show no backlog after the
   first backup.
6. Delete the old resources: the database, server, app, homepage, GeoIP
   service and Gotenberg. Then delete `/root/olauda.dump`, which holds every
   account unencrypted.
7. Delete the GitHub secrets the old workflows used: `COOLIFY_WEBHOOK_APP`,
   `COOLIFY_WEBHOOK_SERVER`, `COOLIFY_WEBHOOK_HOMEPAGE`,
   `COOLIFY_WEBHOOK_GEOIP_SERVICE`, `VITE_CLOUDINARY_CLOUD_NAME`, and
   `VITE_API_URL` and `VITE_HOMEPAGE_URL`, which are variables now.

## Rolling back

Every image stays in GHCR under its commit's tag. To go back, set the
stack's tag variable in Coolify to an earlier `sha-<commit>` and redeploy
the resource, or re-run an earlier successful run of the stack's workflow.
A rollback of the server does not undo its database migrations.
