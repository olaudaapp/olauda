# Deployment

Olauda runs on one server as Docker Compose stacks. GitHub Actions builds the images and deploys them over SSH.

| Stack | Runs | Deployed |
|---|---|---|
| `proxy` | Caddy, the only thing the internet reaches | on push |
| `app` | API and web app | on push |
| `auth` | Authorization server and sign-in pages | on push |
| `homepage` | Homepage | on push |
| `geoip` | GeoIP lookup | on push |
| `converter` | Gotenberg, converts documents | on push |
| `broker` | Redis, passes events between the servers | on push |
| `analytics` | Umami, counts homepage visits | on push |
| `app-db`, `auth-db`, `analytics-db` | Postgres and its daily backup | by hand, as it restarts Postgres |

## Deploying

Push to `main`. The workflow of each changed stack runs the checks, builds the images and updates the server. It fails if a service doesn't become healthy. While a service restarts, Caddy holds requests for up to 30 seconds. If a newer push went live first, an older one leaves out the images the newer one deployed.

By hand: Actions → Deploy … Stack → Run workflow.

## On the server

```bash
olauda up app                          # apply an edited .env
olauda compose app ps                  # any docker compose command
olauda compose app logs -f server
olauda compose app-db exec postgres psql -U postgres
```

Each stack is in `/srv/olauda/<stack>/`. Edit only `.env`; the next deployment overwrites the rest.

## Rolling back

Set the tag in `/srv/olauda/<stack>/images.env` to an earlier `sha-<commit>` and run `olauda up <stack>`. Images older than a week first need `docker login ghcr.io`.

This doesn't undo database migrations: the earlier release runs on the newer database and logs which migrations it doesn't know. That is safe for the release right before, since a migration may not break it (see `AGENTS.md`). Images built before 2027 don't start on a newer database.

Or open an earlier successful run of the stack's workflow and choose **Re-run all jobs**. It deploys the images that run built, even over newer ones. If its log says that an image was left out, set the tag by hand.

## Logs

The server keeps all logs for 28 days, up to 1 GB, also across deployments.

```bash
journalctl -f CONTAINER_NAME=olauda-app-server-1
journalctl CONTAINER_NAME=olauda-proxy-caddy-1 --since "2 hours ago"
```

Containers are named `olauda-<stack>-<service>-1`.

## Backups

Each database is backed up once a day, encrypted, to its own bucket, and kept for 28 days. **Keep the passphrases outside the server too: without them, no backup can be read.**

```bash
olauda compose app-db exec backup sh   # or auth-db, analytics-db
olauda-backup now
olauda-backup list
olauda-backup restore <name>           # overwrites the current data
```

Before restoring, stop the stack that uses the database (`olauda compose app stop`). Start it again afterwards (`olauda up app`).

Set each bucket to keep deleted files for another 28 days (Backblaze B2: Lifecycle Settings). Backups can then be recovered even if someone misuses the server's key.

### Upgrading Postgres to a new major version

1. Run `olauda-backup now` and stop the stack that uses the database.
2. Raise the version in `Dockerfile` and `backup/Dockerfile`, including the `postgresql-NN-cron` package where there is one.
3. Give the data volume a new name in `deploy/<stack>/compose.yaml` and `deploy/host/olauda`, and run `bootstrap.sh` again (see [New server](#new-server)).
4. Deploy the database stack, run `olauda-backup restore <name>`, and start the other stack.

## Configuration

### GitHub

Create the environments `production` and `database`. Limit both to the branch `main` and add the secret `DEPLOY_SSH_KEY`. Whoever has this key controls the server, so use it for nothing else:

```bash
ssh-keygen -t ed25519 -N '' -C github-actions-deploy -f olauda-deploy
```

`olauda-deploy` is the secret, `olauda-deploy.pub` goes to `bootstrap.sh`.

Repository variables:

| Variable | Value |
|---|---|
| `DEPLOY_HOST` | Server address |
| `DEPLOY_SSH_KNOWN_HOSTS` | Output of `ssh-keyscan -t ed25519 <host>` |
| `VITE_API_URL`, `VITE_APP_URL`, `VITE_AUTH_URL`, `VITE_HOMEPAGE_URL` | Public addresses, such as `https://app.olauda.com` |
| `APPLE_TEAM_ID` | Apple Developer team |
| `ANDROID_CERT_SHA256` | Fingerprints of Play's signing key and the upload key, comma-separated |
| `ANDROID_DEBUG_CERT_SHA256` | Fingerprint of the debug key |

Check the scanned host key: `ssh-keygen -lf <(ssh-keyscan -t ed25519 <host>)` must match `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the server.

### Server

Each stack's `.env.example` explains its variables. Put values with spaces, `#` or `$` in single quotes. Run `olauda up <stack>` after a change.

- **Proxy:** list only domains that already have a DNS record, or Caddy gets no certificate.
- **Broker:** its `.env` holds only password hashes; the passwords go into `EVENT_BROKER_URL` of `app` and `auth`. To change one, update the hash, run `olauda up broker`, then update the URL and run `olauda up` for that stack.
- **Another proxy or CDN in front of Caddy:** add its addresses to `trusted_proxies` in the Caddyfile, or every visitor appears to have the same address.

## Networks

`olauda` creates them on the server. Only Caddy opens ports to the internet (80 and 443).

| Network | Connects |
|---|---|
| `olauda-proxy` | Caddy and everything with a domain |
| `olauda-services` | API, authorization server, GeoIP |
| `olauda-broker` | Redis, API, authorization server |
| `olauda-database` | API and its Postgres |
| `olauda-auth-database` | Authorization server and its Postgres |
| `olauda-analytics-database` | Umami and its Postgres |
| `olauda-converter` | API and Gotenberg |

Gotenberg opens files that users upload, so it is kept away from the databases and can't load anything a document links to.

## Analytics

Umami counts homepage visits without cookies and without storing addresses. The app counts nothing. To set it up:

1. Create the DNS record and set `ANALYTICS_DOMAIN` in the proxy's `.env`.
2. Fill in the `.env` of `analytics-db` and `analytics`, with the same `ANALYTICS_POSTGRES_PASSWORD`.
3. Run Deploy Analytics Database Stack, then Deploy Analytics Stack and Deploy Proxy Stack.
4. **Open Umami right away** and sign in as `admin` with the password `umami`. Change the password and turn on two-factor authentication.
5. Add the website `olauda.com`. Put its ID into the homepage's `.env` as `NUXT_PUBLIC_ANALYTICS_WEBSITE_ID`, Umami's address as `NUXT_PUBLIC_ANALYTICS_URL`, and run `olauda up homepage`.

## Native apps

The workflow **Native Apps** builds both apps on every push that changes them:

| | Store build | Debug build |
|---|---|---|
| App ID | `com.olauda.app` | `com.olauda.app.debug` |
| Android | Internal testing in the Play Store | APK in the run's artifacts |
| iOS | TestFlight, "Olauda" | TestFlight, "Olauda Debug" |

Both can be installed side by side and use the real servers.

- Each build commits a new version number to `main`, so pull before your next push. Never change the version by hand.
- The iOS apps are put together and signed on Linux. Only when `ios/` or a dependency changed does a Mac first build their native part (**iOS Template**). GitHub has few Macs, so this can take a while.
- Sign-in returns to the app only if app.olauda.com names the app's team (iOS) or certificate (Android). After changing `APPLE_TEAM_ID` or an `ANDROID_…CERT_SHA256`, run Deploy App Stack and check `https://app.olauda.com/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`.

### Android

Secrets for the store build: `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`olauda-upload`) and `ANDROID_KEY_PASSWORD`. Create the key once and keep it safe:

```bash
keytool -genkeypair -v -keystore olauda-upload.jks -alias olauda-upload \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 olauda-upload.jks   # ANDROID_UPLOAD_KEYSTORE_BASE64
```

Play signs the app again with its own key. Its fingerprint is in Play Console → Test and release → App integrity → App signing.

The debug key, `ANDROID_DEBUG_KEYSTORE_BASE64`:

```bash
keytool -genkeypair -v -keystore olauda-debug.jks -alias androiddebugkey \
  -storepass android -keypass android -keyalg RSA -keysize 4096 \
  -validity 10000 -dname "CN=Olauda Debug"
base64 -w0 olauda-debug.jks    # ANDROID_DEBUG_KEYSTORE_BASE64
keytool -list -v -keystore olauda-debug.jks -storepass android \
  | grep SHA256                # ANDROID_DEBUG_CERT_SHA256
```

For local debug builds, point `ANDROID_DEBUG_KEYSTORE_PATH` to this file, or sign-in ends in the browser.

Uploading to the Play Store:

1. Upload the first App Bundle by hand in Play Console (Testing → Internal testing) and add the testers.
2. In Google Cloud, enable the Google Play Android Developer API. Create a service account without a role, and a JSON key for it.
3. In Play Console → Users and permissions, invite the service account, only for Olauda and only for releases to testing tracks.
4. Save the JSON as the secret `PLAY_SERVICE_ACCOUNT_JSON` and delete the file.
5. While Play Console calls the app a draft, set the variable `PLAY_RELEASE_STATUS` to `draft` and start each release there. Delete the variable afterwards.

To install a debug build, download `olauda-android-debug` from the run and use `adb install -r app-debug.apk`. Inspect it at `chrome://inspect`.

### iOS

No Mac needed.

1. In the Apple Developer account, register `com.olauda.app` and `com.olauda.app.debug` with Associated Domains and App Groups, and for each of them the extensions `<app ID>.PushService`, `<app ID>.Share` and `<app ID>.Widgets`. Register every new extension or capability before you push it. The profiles are created automatically.
2. In App Store Connect, create the apps "Olauda" and "Olauda Debug" with these IDs.
3. Under Users and Access → Integrations, create a team key with the role Admin. Save it as `APP_STORE_CONNECT_API_KEY` (content of the `.p8` file, which can be downloaded only once), `APP_STORE_CONNECT_API_KEY_ID` and `APP_STORE_CONNECT_API_ISSUER_ID`.
4. Create a distribution certificate. **It expires after a year.** Without it, a Mac builds and signs both apps on every push, which takes ten minutes or more; **Retry Native Apps** then starts a build again when GitHub had no Mac free.

   ```bash
   # Without the variable, Git Bash turns the subject into a path.
   MSYS_NO_PATHCONV=1 openssl req -new -newkey rsa:2048 -nodes -keyout distribution.key \
     -out distribution.certSigningRequest -subj "/CN=Olauda CI"
   ```

   Upload the `.certSigningRequest` under Certificates → + → Apple Distribution and download `distribution.cer`:

   ```bash
   openssl x509 -inform DER -in distribution.cer -out distribution.pem
   cat distribution.key distribution.pem   # APPLE_DISTRIBUTION_CERTIFICATE
   ```

   Delete the local files. When renewing, revoke the old certificate once a build has used the new one.
5. In TestFlight, add internal testers to both apps, in a group with automatic distribution.

To inspect the debug build, turn on Web Inspector on the device (Settings → Apps → Safari → Advanced) and open Safari's Develop menu on a Mac.

### Push notifications

Optional, for each platform on its own. Run `olauda up app` after setting the variables.

**Android**

1. Register both app IDs in one Firebase project and enable the Firebase Cloud Messaging HTTP v1 API.
2. Save `google-services.json` as the secret `ANDROID_GOOGLE_SERVICES_BASE64`. For local builds, put the file into `services/app/client/android/app/`.
3. Give a service account permission to send messages. Put its JSON key into the app stack's `.env` as `FCM_SERVICE_ACCOUNT_BASE64`.

**iOS**

1. Turn on Push Notifications and Communication Notifications for both app IDs.
2. Allow automatic signing for the extensions `<app ID>.PushService` and the Keychain groups `<app ID>.pushkeys`.
3. Connect `com.olauda.app.Widgets` to the App Group `group.com.olauda.app.share`, and `com.olauda.app.debug.Widgets` to `group.com.olauda.app.debug.share`.
4. Set `APNS_TEAM_ID`, `APNS_KEY_ID` and `APNS_KEY_BASE64` (the `.p8` key) in the app stack's `.env`. Leave `APNS_SANDBOX=false`, also for TestFlight.

All Base64 values are a single line (`base64 -w0`). Messages are encrypted, so Google and Apple can't read them.

To test, sign in as two members on two phones and post an announcement from one. Only the other should get it.

## New server

1. Point the domains to the server. In the Hetzner Cloud Console, add a firewall that allows only TCP 22, 80, 443 and UDP 443. A firewall on the server itself doesn't work, as Docker bypasses it.
2. Set up [GitHub](#github).
3. Run the setup script. It is safe to run again, and has to be whenever `deploy/host` changes:

   ```bash
   ssh root@<host> mkdir -p /root/olauda-host
   scp deploy/host/bootstrap.sh deploy/host/olauda root@<host>:/root/olauda-host/
   ssh root@<host> "bash /root/olauda-host/bootstrap.sh '$(cat olauda-deploy.pub)'"
   ```

4. Fill in every `/srv/olauda/<stack>/.env`.
5. Run the deploy workflows: proxy, converter, broker, the databases, then the rest.
