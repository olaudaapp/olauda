/*
 * The variables the two servers start with. Every one they read is set here, so
 * neither ever picks up a real key from a `.env` file: nothing the local stack
 * does reaches Resend, Cloudinary or Hetzner. `dev/.env` can opt in to single
 * real services (see dev/.env.example).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { REPO } from './paths.mjs';

const OPT_IN = [
  'GEMINI_API_KEY',
  'GOOGLE_OAUTH_CLIENT_ID',
  'GOOGLE_OAUTH_CLIENT_SECRET',
];

export function optedIn() {
  const file = path.join(REPO, 'dev/.env');
  if (!existsSync(file)) return {};
  const values = parseEnv(readFileSync(file, 'utf8'));
  return Object.fromEntries(
    OPT_IN.filter((name) => values[name]?.trim()).map((name) => [
      name,
      values[name].trim(),
    ]),
  );
}

export function serverEnvironments(config, secrets) {
  const real = optedIn();
  const outside = `${config.controlUrl}/outside`;
  const database = (name) =>
    `postgres://postgres@127.0.0.1:${config.ports.postgres}/${name}`;
  const shared = {
    HOME: process.env.HOME,
    PATH: process.env.PATH,
    RUST_LOG: process.env.RUST_LOG ?? '',
    NODE_ENV: 'development',
    APP_ORIGIN: config.appOrigin,
    API_ORIGIN: config.apiOrigin,
    AUTH_ISSUER: config.authOrigin,
    EVENT_BROKER_URL: `redis://127.0.0.1:${config.ports.redis}`,
    GEOIP_SERVICE_URL: `${outside}/geoip`,
    RESEND_API_KEY: 're_local',
    RESEND_BASE_URL: `${outside}/resend`,
  };
  if (!shared.RUST_LOG) delete shared.RUST_LOG;

  return {
    api: {
      ...shared,
      PORT: String(config.ports.api),
      DATABASE_URL: database('olauda_app'),
      AUTH_INTERNAL_URL: `http://127.0.0.1:${config.ports.auth}`,
      API_CLIENT_SIGNING_KEY: secrets.apiClientKey.private,
      ENCRYPTION_KEY: secrets.apiEncryptionKey,
      CLOUDINARY_CLOUD_NAME: 'local',
      CLOUDINARY_API_KEY: 'local',
      CLOUDINARY_API_SECRET: 'local',
      GOTENBERG_URL: `${outside}/gotenberg`,
      HETZNER_API_TOKEN: 'local',
      HETZNER_SERVER_ID: '4711',
      GEMINI_API_KEY: real.GEMINI_API_KEY ?? 'local',
      OUTSIDE_SERVICES_URL: outside,
    },
    auth: {
      ...shared,
      PORT: String(config.ports.auth),
      DATABASE_URL: database('olauda_auth'),
      AUTH_SIGNING_KEYS: secrets.authSigningKey.private,
      API_CLIENT_PUBLIC_KEYS: secrets.apiClientKey.public,
      WEBAUTHN_RP_ID: 'localhost',
      AUTH_ENCRYPTION_KEY: secrets.authEncryptionKey,
      AUTH_KEY_PEPPER: secrets.authKeyPepper,
      PASSWORD_RESET_JWT_SECRET: secrets.passwordReset,
      MFA_PENDING_JWT_SECRET: secrets.mfaPending,
      OAUTH_PENDING_JWT_SECRET: secrets.oauthPending,
      EMAIL_FROM: 'Olauda <noreply@olauda.test>',
      GOOGLE_OAUTH_CLIENT_ID: real.GOOGLE_OAUTH_CLIENT_ID ?? '',
      GOOGLE_OAUTH_CLIENT_SECRET: real.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
    },
  };
}
