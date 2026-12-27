/*
 * Signs a browser in as anyone with one click. The dev tools write only the
 * browser's sign-in at the authorization server; the rest is the regular flow
 * (`/authorize`, code, callback), so the servers need no back door.
 */
import { createHash, randomBytes } from 'node:crypto';
import { DATABASES, withClient } from '../databases.mjs';

const BROWSER_COOKIE = '__Host-auth_session';
const APP_COOKIE = '__Host-session';
const HOURS = 12;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export function cookieOf(request, name) {
  const pair = (request.headers.cookie ?? '')
    .split('; ')
    .find((part) => part.startsWith(`${name}=`));
  return pair?.slice(name.length + 1) ?? null;
}

async function webSession(config, request) {
  const token = cookieOf(request, APP_COOKIE);
  if (!token) return null;
  return withClient(config, DATABASES.api, async (db) => {
    const { rows } = await db.query(
      `SELECT user_id AS "userId", family_id AS "familyId" FROM web_sessions
       WHERE token_hash = $1 AND expires_at > now()`,
      [sha256(token)],
    );
    return rows[0] ?? null;
  });
}

/** Who the browser is signed in as in the app, by the API's own sessions. */
export async function signedInUser(config, request) {
  return (await webSession(config, request))?.userId ?? null;
}

/**
 * Ends the browser's session at the authorization server alone, as another
 * device would. The API only learns of it through the event broker.
 */
export async function endSessionElsewhere(config, request) {
  const session = await webSession(config, request);
  if (!session) throw new Error('Nobody is signed in.');
  await withClient(config, DATABASES.auth, (db) =>
    db.query(
      `UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = 'session_revoked'
       WHERE family_id = $1 AND revoked_at IS NULL`,
      [session.familyId],
    ),
  );
}

const cookieIn = (response, name) =>
  response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(`${name}=`));
const valueOf = (cookie) => cookie.split(';')[0];

/** Returns the `Set-Cookie` headers that sign a browser in. */
export async function signIn(config, userId, { userAgent, ip }) {
  const token = randomBytes(32).toString('base64url');
  await withClient(config, DATABASES.auth, (db) =>
    db.query(
      `INSERT INTO browser_sessions (token_hash, user_id, authenticated_at, methods, expires_at)
       VALUES ($1, $2, now(), '{pwd}', now() + make_interval(hours => $3))`,
      [sha256(token), userId, HOURS],
    ),
  );
  const headers = { 'user-agent': userAgent, 'x-forwarded-for': ip };
  const visit = (url, cookie) =>
    fetch(url, {
      headers: { ...headers, ...(cookie && { cookie }) },
      redirect: 'manual',
    });
  const local = (url, port) => {
    const { pathname, search } = new URL(url);
    return `http://127.0.0.1:${port}${pathname}${search}`;
  };

  const start = await visit(`http://127.0.0.1:${config.ports.api}/auth/login`);
  const login = valueOf(cookieIn(start, '__Host-login'));
  const authorized = await visit(
    local(start.headers.get('location'), config.ports.auth),
    `${BROWSER_COOKIE}=${token}`,
  );
  const callback = authorized.headers.get('location');
  if (!callback?.startsWith(config.apiOrigin)) {
    throw new Error(
      'The authorization server refused the sign-in, as it does for banned accounts.',
    );
  }
  const signedIn = await visit(local(callback, config.ports.api), login);
  const session = cookieIn(signedIn, APP_COOKIE);
  if (!session) {
    throw new Error(
      `The API refused the sign-in: ${signedIn.headers.get('location')}`,
    );
  }
  return [
    session,
    `${BROWSER_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax`,
  ];
}
