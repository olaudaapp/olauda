# Deployment

Olauda runs on one server as Docker Compose stacks. Everything about them is
in this directory: which images run, how they are configured, which networks
connect them, and the script the server deploys them with. GitHub Actions
builds the images and deploys over SSH; the server builds nothing. Only
environment-specific values live on the server: secrets and domains.

| Stack | Runs | From | Deployed by |
|---|---|---|---|
| `proxy/` | Caddy: TLS and routing for every domain | | `deploy-proxy.yaml` |
| `converter/` | Gotenberg (LibreOffice) | | `deploy-converter.yaml` |
| `broker/` | Redis, the event broker between the services | | `deploy-broker.yaml` |
| `app/` | The API and the web app | `services/app/server`, `services/app/client` | `deploy-app.yaml` |
| `app-db/` | The API's Postgres with pg_cron, its daily encrypted backup | `services/app/db` | `deploy-app-db.yaml`, started by hand |
| `auth/` | The authorization server and the auth client | `services/auth/server`, `services/auth/client` | `deploy-auth.yaml` |
| `auth-db/` | The authorization server's Postgres with pg_cron, its daily encrypted backup | `services/auth/db` | `deploy-auth-db.yaml`, started by hand |
| `geoip/` | The GeoIP lookup | `services/geoip/server` | `deploy-geoip.yaml` |
| `homepage/` | The homepage | `services/homepage/client` | `deploy-homepage.yaml` |
| `analytics/` | Umami, which counts visits to the homepage | | `deploy-analytics.yaml` |
| `analytics-db/` | Umami's Postgres, its daily encrypted backup | `services/analytics/db` | `deploy-analytics-db.yaml`, started by hand |

A stack is what is released and restarted together: one per domain of the
repository, and the databases apart from the services that use them. A
domain's release never touches another's, a database restarts only when its
own image changes and only when started by hand, the proxy is the only thing
the internet reaches, and the converter opens untrusted documents on its own.
Within a stack, a deployment replaces only the services whose image or
configuration changed. Each stack keeps its own secrets; none sees another's.

What the stacks share belongs to the server, not to any stack: the networks
between them and the volumes of the databases and the broker. `olauda` creates them before a
stack that uses them starts, so removing or renaming a stack never takes them
along.

## How a deployment works

1. A push to `main` changes files a stack depends on.
2. The stack's workflow checks the stack's code (`ci.yaml`, only the parts
   the stack is made of) and beside that builds the changed images
   (`build-image.yaml`), each tagged `sha-<commit>`. Tags never move, so a
   deployment always names exactly the builds it runs. An image whose checks
   fail stays in the registry unused.
3. Once checks and builds have both passed, `deploy-stack.yaml` connects to
   the server as `deploy` and sends the stack's directory along with the new
   tags. The key may run nothing but `olauda deploy` (`host/olauda`).
4. On the server, `olauda deploy` puts the files in
   `/srv/olauda/<stack>/`, records the tags in `images.env`, pulls the images
   with the workflow's own short-lived token and runs `docker compose up
   --wait`, which replaces only the containers whose image or configuration
   changed and waits until each one is healthy. A service that does not get
   healthy fails the workflow.

A stack deploys once per push, with every image of it the push changed. The
database stacks restart Postgres, so they deploy only when started by hand
(Actions → Deploy … Database Stack → Run workflow), never on a push.

While a service restarts, Caddy holds its requests for up to 30 seconds
instead of failing them, so a deployment shows as a short delay at most.

## On the server

```
/srv/olauda/<stack>/
  compose.yaml, …   deployed by GitHub Actions; never edit, the next deployment overwrites them
  .env.example      the variables the stack reads, deployed along
  .env              secrets and domains, written by hand after .env.example (mode 600)
  images.env        the image tags running, written by deployments
```

`olauda` (installed by `host/bootstrap.sh`) runs Compose with the right
project, files and variables:

```bash
olauda up app                               # apply an edited .env
olauda compose app ps                       # any docker compose command
olauda compose app logs -f server           # follow the API's log
olauda compose app-db exec postgres psql -U postgres
olauda compose homepage restart client
```

## Logs

Every service writes to stdout and stderr, and Docker hands that to the
systemd journal of the server (`log-driver: journald` in
`/etc/docker/daemon.json`). The journal keeps it for 28 days, or up to 1 GB
(`/etc/systemd/journald.conf.d/olauda.conf`), whichever ends first. The
journal belongs to the server, not to a container, so a deployment that
recreates a container keeps its logs.

The API and the authorization server write JSON, one event per line. The
other services keep the formats they ship with.

```bash
journalctl -f CONTAINER_NAME=olauda-app-server-1               # follow one service live
journalctl CONTAINER_NAME=olauda-proxy-caddy-1 --since "2 hours ago"
journalctl CONTAINER_NAME=olauda-auth-server-1 -o cat | jq      # the authorization server's JSON, with jq installed
journalctl --disk-usage                                         # what the journal holds now
olauda compose app logs -f server                               # the API's, through Compose
```

The container names follow `olauda-<stack>-<service>-1`.

## Networks

All created by `olauda` on the server; every stack names them as external.

- `olauda-proxy`: Caddy and the services with a domain (the app's and the
  auth stack's `server` and `client`, the homepage, Umami), under the aliases the
  Caddyfile names. Nothing else is on it, so Caddy reaches neither a
  database nor Gotenberg.
- `olauda-services` (internal): the API, the authorization server and the
  GeoIP service. The API calls the authorization server's token endpoint and
  service API (`/internal`) on it, and the authorization server asks the
  GeoIP service. Caddy answers `/internal` from the internet with 404 on both
  domains.
- `olauda-broker` (internal): Redis and the services that publish or consume
  events, today the authorization server and the API. Each signs in as a
  Redis user of its own, which may add only to its own streams and read only
  the ones it consumes (see [docs/event-architecture.md](../docs/event-architecture.md)).
- `olauda-database` (internal): the API's Postgres, its backup and the API.
- `olauda-auth-database` (internal): the authorization server's Postgres, its
  backup and the authorization server. The API is not on it: it reaches
  accounts and credentials only through the authorization server's service
  API.
- `olauda-converter` (internal): Gotenberg and the API, which sends it
  documents.
- `olauda-analytics-database` (internal): Umami's Postgres, its backup and
  Umami.
- Each stack's own `default` network, which reaches the internet, for the
  services that need it: the servers, the backups (for their bucket), the
  GeoIP service (for MaxMind) and the homepage. The web app and the auth
  client are static and join only the proxy network.

The database networks keep the names they had before the stacks were split
by domain, so their hosts (`olauda-postgres`, `olauda-auth-postgres`) stayed
what every `DATABASE_URL` names. Only Caddy publishes ports (80 and 443).
A stack starts without the others: the API waits for the authorization
server's keys until it answers, both servers connect to the broker once it
answers (the authorization server's events wait in its outbox until then),
and a lost event ends a web session at its next refresh instead.

Gotenberg is a stack of its own because LibreOffice opens documents any
member uploaded. A document can link remote images or data that LibreOffice
would fetch while converting, from internal services (SSRF) or anywhere.
Gotenberg itself refuses every such fetch
(`--libreoffice-deny-private-ips`, `--libreoffice-deny-public-ips`), runs
without Chromium, without the routes that download from or send to given
URLs, without Linux capabilities and with bounded memory and processes. Its
own stack keeps it off the database networks and away from every other
stack's secrets.

The server takes the client's address from the first `X-Forwarded-For`
entry, which Caddy sets to the address it sees and never takes from the
client. If a CDN or another proxy is ever put in front of Caddy, its address
ranges have to be listed as `trusted_proxies` in the Caddyfile, or every
request appears to come from that proxy.

## Configuration

### GitHub

Repository → Settings → Environments: create `production` and `database`.
In both, limit deployments to the branch `main` and add the secret
`DEPLOY_SSH_KEY`, the private half of the deploy key. The free plan offers no
required reviewers for private repositories, so the database stacks are
started by hand instead (see above).

Repository → Settings → Secrets and variables → Actions → Variables:

| Variable | Value |
|---|---|
| `DEPLOY_HOST` | The server's address, such as `91.98.235.207` |
| `DEPLOY_SSH_KNOWN_HOSTS` | The server's host key line, from `ssh-keyscan -t ed25519 <host>`, checked against the server (see below) |
| `VITE_API_URL` | The API's address, baked into the web app |
| `VITE_HOMEPAGE_URL` | The homepage's address, baked into the web app and the auth client |
| `VITE_APP_URL` | The web app's address, such as `https://app.olauda.com` |
| `VITE_AUTH_URL` | The authorization server's address, such as `https://auth.olauda.com` |
| `APPLE_TEAM_ID` | The Apple Developer team of the iOS apps, such as `ABCDE12345`; the app's domain then serves `apple-app-site-association`, and Native Apps signs the iOS builds for it |
| `ANDROID_CERT_SHA256` | The SHA-256 fingerprints of the Android store app's signing certificates (Play's app signing key, and the upload key), comma-separated; the app's domain then serves `assetlinks.json` |
| `ANDROID_DEBUG_CERT_SHA256` | The SHA-256 fingerprint of the team's Android debug key (see [Native apps](#native-apps)); `assetlinks.json` then vouches for the debug builds too |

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

Each stack's `.env` holds the variables its `compose.yaml` reads, as its
`.env.example` lists and explains them; the image tags are filled in by the
deployments (`images.env`). Values are written as `NAME=value`, one per
line. A value with spaces, `#` or `$` goes in single quotes:
`EMAIL_FROM='Olauda <noreply@olauda.com>'`. After editing a `.env`,
`olauda up <stack>` applies it.

- The proxy needs a DNS record for every domain before it starts, or the
  certificate cannot be issued; list only domains that have one.
- The database stacks back up to buckets of their own, with keys and
  passphrases of their own. Set each bucket to keep a deleted file's prior
  version for 28 days (in Backblaze B2: Lifecycle Settings, "Keep prior
  versions for this number of days"). A deleted backup can then still be
  recovered for four more weeks, even if the key on the server is misused,
  and is gone for good after eight weeks in all. Keep the passphrases outside
  the server too: no backup can be read without them.
- The converter needs no variables.
- The broker's `.env` holds only the SHA-256 hashes of the services' broker
  passwords; each password goes into the `EVENT_BROKER_URL` of its own
  service's stack (`auth`, `app`), so no stack holds another's. To change a
  password, write the new hash and run `olauda up broker`, then write the new
  URL and run `olauda up` for the service. Its events wait in the outbox
  meanwhile.
- The proxy needs `ANALYTICS_DOMAIN`, the homepage `NUXT_PUBLIC_ANALYTICS_URL`
  and `NUXT_PUBLIC_ANALYTICS_WEBSITE_ID`; see [Analytics](#analytics).

## Analytics

The homepage counts its visits with [Umami](https://umami.is), which runs on
the server like everything else: the `analytics` stack, with its database in
`analytics-db`. The app counts nothing. The homepage loads the tracker
(`/script.js`) from Umami's domain and reports there (`/api/send`); the
dashboard is on the same domain, behind Umami's own sign-in.

Umami trusts only `X-Forwarded-For` for the visitor's address
(`CLIENT_IP_HEADER`), which Caddy writes. It needs the address for the
country and to group a visit's pages, and stores neither the address nor a
cookie. Telemetry and update checks are off; a new Umami version is a new
pinned image in `analytics/compose.yaml`, and Umami migrates its database on
its first start.

Setting it up, once:

1. A DNS record for Umami's domain (`analytics.olauda.com`), then
   `ANALYTICS_DOMAIN` in the proxy's `.env`.
2. The `.env` of `analytics-db` and `analytics`, after their `.env.example`.
   Both name the same `ANALYTICS_POSTGRES_PASSWORD`.
3. Run **Deploy Analytics Database Stack**, then **Deploy
   Analytics Stack** and **Deploy Proxy Stack**.
4. Open Umami's domain at once and sign in as `admin` with the password
   `umami`, which every new Umami starts with; change it right away (Settings
   → Profile), and turn on two-factor authentication.
5. Settings → Websites → Add website: `olauda.com`. Its website ID goes into
   the homepage's `.env` as `NUXT_PUBLIC_ANALYTICS_WEBSITE_ID`, with
   `NUXT_PUBLIC_ANALYTICS_URL=https://analytics.olauda.com`; then
   `olauda up homepage`. The homepage reads both at start, so no build is
   needed.

## Native apps

### Encrypted push notifications

The API sends group and system announcements and schedule changes to native sessions.
The app asks for permission after sign-in. Web sessions do not register.
Enable either provider independently in the app stack and restart the API.

- For Android, register both `com.olauda.app` and `com.olauda.app.debug` in
  the same Firebase project. Download a `google-services.json` containing both
  clients. Put its single-line base64 in the Actions secret
  `ANDROID_GOOGLE_SERVICES_BASE64`, or place the file in
  `services/app/client/android/app/` for a local build. Enable the Firebase
  Cloud Messaging HTTP v1 API. Give a service account permission to send FCM
  messages and put its JSON key in `FCM_SERVICE_ACCOUNT_BASE64` as single-line
  base64 on the API server only.
- For iOS, enable Push Notifications and Communication Notifications on both
  app IDs. Allow automatic signing for both notification service extensions
  (each app ID plus `.PushService`) and the matching shared Keychain groups
  (each app ID plus `.pushkeys`).
  The Share and Widgets extensions use the same App Group as their app.
  Associate `com.olauda.app.Widgets` with `group.com.olauda.app.share` and
  `com.olauda.app.debug.Widgets` with `group.com.olauda.app.debug.share`.
  Set `APNS_TEAM_ID`, `APNS_KEY_ID` and `APNS_KEY_BASE64` (single-line base64
  of the APNs signing key in .p8 format). Use production APNs for both
  TestFlight builds and the store. Set `APNS_SANDBOX=true` only on a separate
  API used with development-signed apps.

Each device shares a random AES-256 key with the API over authenticated HTTPS.
The API seals the registration at rest with a separate key derived from
`ENCRYPTION_KEY`. Providers see routing information, timing and a padded
ciphertext. iOS can show a generic Olauda alert if the extension cannot run.
The notification itself can show group names and announcement text according
to the device's preview settings. A group's notification shows the group's
picture, or its initial, with the app icon as a badge: the sealed payload
carries a signed Cloudinary link, which the device loads like the app does,
and the group becomes a conversation (iOS communication notifications, Android
conversation shortcuts), which signing out removes. Registrations renew on app
resume and stop receiving messages after 30 days of inactivity.

For a smoke test, sign in as different members on two physical devices and
allow notifications. Background the apps. Post an announcement from one and
check only the other receives it, with the group's picture. Move and cancel a
lesson, then undo the change. Check a member whose personalized timetable
hides that course stays silent. Repeat after signing out and after revoking a
session remotely.

### Building the apps

**Native Apps** (`.github/workflows/native-apps.yaml`) builds both apps for
every push to `main` that changes them, once the app client's checks have
passed, so testers always have the current one. A newer push cancels a build
still running. It can also be started by hand (Actions → Native Apps → Run
workflow). Each platform gets two builds of the same bundle, talking to the
same servers:

| | Store build | Debug build |
|---|---|---|
| App id | `com.olauda.app` | `com.olauda.app.debug`, installs beside the store app |
| Name on the device | Olauda | Olauda Debug |
| Sign-ins and account actions return on | `https://app.olauda.com/app/callback` | `https://app.olauda.com/app/debug/callback` |
| Android | Signed App Bundle (`olauda-android-release`), uploaded to the Play Store's internal testing | APK (`olauda-android-debug`), installed directly, web view debuggable |
| iOS | Uploaded to TestFlight, app "Olauda" | Uploaded to TestFlight, app "Olauda Debug", web view inspectable in Safari |

The Android files are also the run's artifacts (Actions → the run →
Artifacts); until the Play Store's service account is set up (see
[Android](#android)), the App Bundle is only there.
The iOS builds appear in TestFlight a few minutes after the run; until the
signing below is set up, iOS is only compiled for the simulator, unsigned.
A sign-in or an account action returns into an app only once the app's
domain vouches for it (`apple-app-site-association` with `applinks` and
`webcredentials`, `assetlinks.json`, written by
`services/app/client/nginx/render-app-links.sh`); without that, it ends in the
browser. The apps open these pages in the system's browser for signing in
(iOS: `ASWebAuthenticationSession`, Android: an Auth Tab), which hands the
link straight back without asking whether to open the app. A browser without
Auth Tabs shows the page in a Custom Tab, and the link reaches the app as an
App Link. Either way Android checks the build's signature against
`assetlinks.json`: a debug APK signed with another key gets no sign-in back.

- Every build first numbers the next version, `YYYY.MMDD.N` for the N-th
  build of the day (`services/app/client/scripts/bump-version.mjs`), and commits it to
  `main` as `github-actions[bot]`: `version` in `services/app/client/package.json`
  and `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in the iOS project;
  Android derives its version name and code from `package.json` (2026.1024.3
  is code 26102403). The version is what the app sends as `X-Client-Version`.
  The API serves every version from the platform's minimum on, which
  superadmins set, and always the newest one it was built with. Never set a
  version by hand.
- The bot's commit starts no other workflow, but it is on `main`: pull before
  the next push (`git pull --rebase --autostash`). The API, which reads the
  newest version from `services/app/client/package.json`, picks it up with its
  next deployment.
- GitHub sometimes has no Mac left for an iOS job and gives up on it after 15
  minutes. **Retry Native Apps** (`native-apps-retry.yaml`) then starts the job
  again, up to twice; a build that really failed is not repeated.
- The variables `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256` and
  `ANDROID_DEBUG_CERT_SHA256` (see [GitHub](#github)) let the app's domain
  vouch for the apps. They are baked into the app client's image, so they
  take effect with the next deployment of the app stack that builds it
  (**Deploy App Stack** with building). Check the result at
  `https://app.olauda.com/.well-known/assetlinks.json` and
  `/.well-known/apple-app-site-association`.

### Android

- The upload key signs the store build, made once and kept outside the
  repository:

  ```bash
  keytool -genkeypair -v -keystore olauda-upload.jks -alias olauda-upload \
    -keyalg RSA -keysize 4096 -validity 10000
  base64 -w0 olauda-upload.jks   # the value of ANDROID_UPLOAD_KEYSTORE_BASE64
  ```

  Repository → Settings → Secrets and variables → Actions → Secrets:
  `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS` (`olauda-upload`), `ANDROID_KEY_PASSWORD`. Google
  Play's app signing re-signs what is uploaded with its own key; its
  fingerprint is in Play Console → Test and release → App integrity → App
  signing. Both fingerprints go into `ANDROID_CERT_SHA256`.
- Uploading to the Play Store's internal testing needs a service account.
  Until it is set up, the run says so and the App Bundle is uploaded by hand:

  1. In Play Console, upload the first App Bundle by hand (Test and release →
     Testing → Internal testing → Create new release) if the app has none
     yet, as the API cannot create an app's first release. Add the testers on
     the same page's Testers tab, and open its link on their phones.
  2. In a Google Cloud project, enable the Google Play Android Developer API
     and create a service account without any role. Create a JSON key for it.
  3. In Play Console → Users and permissions, invite the service account's
     address with access to "Olauda" only and the permission to release to
     testing tracks.
  4. The content of the JSON file goes into the repository secret
     `PLAY_SERVICE_ACCOUNT_JSON`. Delete the local file afterwards.
  5. While Play Console still calls the app a draft (it was never released),
     Google takes draft releases only: set the variable
     `PLAY_RELEASE_STATUS` to `draft` and start each release in Play Console,
     then delete the variable once the app is out of draft.
- The team's debug key signs every debug build, so each one is vouched for
  and installs over the last. It uses the conventional debug passwords; the
  file is what stays secret:

  ```bash
  keytool -genkeypair -v -keystore olauda-debug.jks -alias androiddebugkey \
    -storepass android -keypass android -keyalg RSA -keysize 4096 \
    -validity 10000 -dname "CN=Olauda Debug"
  base64 -w0 olauda-debug.jks    # the value of ANDROID_DEBUG_KEYSTORE_BASE64
  keytool -list -v -keystore olauda-debug.jks -storepass android \
    | grep SHA256                # the value of ANDROID_DEBUG_CERT_SHA256
  ```

  The secret `ANDROID_DEBUG_KEYSTORE_BASE64`, the variable
  `ANDROID_DEBUG_CERT_SHA256`. A local debug build signs with it when
  `ANDROID_DEBUG_KEYSTORE_PATH` points to the file; without it, Gradle uses
  the machine's own debug key and sign-ins end in the browser.
- To test a debug build: download `olauda-android-debug`, unzip it and
  install `app-debug.apk` (on the phone, allow installing from the browser
  or file manager; or `adb install -r app-debug.apk`). Its web view shows
  up in Chrome's `chrome://inspect`.

### iOS

Xcode signs in the cloud with an App Store Connect API key: it registers the
app ids and creates the provisioning profiles itself, and the store builds
are signed with the cloud-managed distribution certificate. Only archiving
needs a development certificate of our own, kept in the secrets: without
one, every run would issue a new one until Apple refuses any more. No Mac is
needed.

1. In the Apple Developer account, Certificates, Identifiers & Profiles →
   Identifiers, register `com.olauda.app` and `com.olauda.app.debug` as App
   IDs, each with the capability Associated Domains.
2. In App Store Connect → Apps, create two apps: "Olauda" with
   `com.olauda.app`, "Olauda Debug" with `com.olauda.app.debug`. The debug
   app is only ever used in TestFlight and never submitted for review.
3. App Store Connect → Users and Access → Integrations → App Store Connect
   API → Team Keys: create a key with the role Admin (cloud signing needs
   it). Download the `.p8` file (only possible once) and note the key ID
   and the issuer ID.
4. Repository secrets: `APP_STORE_CONNECT_API_KEY` (the content of the
   `.p8` file), `APP_STORE_CONNECT_API_KEY_ID`,
   `APP_STORE_CONNECT_API_ISSUER_ID`; the variable `APPLE_TEAM_ID`
   (Membership details in the developer account).
5. The development certificate, made with `openssl` and renewed yearly,
   before it expires (Certificates shows the date):

   ```bash
   openssl genrsa -out ci-development.key 2048
   openssl req -new -key ci-development.key -out ci-development.csr -subj "/CN=Olauda CI/C=DE"
   ```

   Certificates → + → Apple Development, upload `ci-development.csr`,
   download `development.cer`, then:

   ```bash
   openssl x509 -inform DER -in development.cer -out ci-development.pem
   openssl pkcs12 -export -legacy -inkey ci-development.key -in ci-development.pem -out ci-development.p12
   base64 -w0 ci-development.p12   # the value of APPLE_DEVELOPMENT_CERTIFICATE_P12_BASE64
   ```

   Repository secrets: `APPLE_DEVELOPMENT_CERTIFICATE_P12_BASE64` and
   `APPLE_DEVELOPMENT_CERTIFICATE_PASSWORD` (the export password, a random
   one such as `openssl rand -base64 24`). Delete the local files afterwards,
   and revoke the old certificate once a run has used the new one.
6. In TestFlight, add the developers as internal testers of both apps, in a
   group with automatic distribution. They install the TestFlight app and
   get every build. Internal builds need no review and stay installable for
   90 days.

To inspect the debug build's web view: Settings → Apps → Safari → Advanced
→ Web Inspector on the device, then Safari on a Mac → Develop.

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
5. Run every stack's workflow in GitHub Actions (Run workflow): **Deploy
   Proxy Stack**, **Deploy Converter Stack**, **Deploy Broker Stack**, the
   two database stacks, then the app, auth, GeoIP and
   homepage stacks, and the analytics stacks (see [Analytics](#analytics)).
   Each first
   deployment builds every image of its stack. On their first start, the API
   and the authorization server migrate their empty databases, which also
   schedules the cleanup jobs.

## Rolling back

Every image stays in GHCR under its commit's tag. To go back, set the tag in
`/srv/olauda/<stack>/images.env` to an earlier `sha-<commit>` and run
`olauda up <stack>`. Unused images built in the last week stay on the
server; an older one needs a `docker login ghcr.io` with a GitHub token that
may read packages. The next deployment of the stack keeps that tag for every image it
does not build anew. A rollback of a server does not undo its database
migrations.
