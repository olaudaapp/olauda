import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import authApi, { asForm } from './authClient';
import { unwrap } from './client';
import { ApiError } from './errors';
import { codeChallenge, randomUrlSafe } from './pkce';

/**
 * The native apps' session. They are a public OAuth client (`olauda-native`):
 * they sign in with an authorization code and PKCE in the system browser
 * (RFC 8252), come back through the App/Universal Link
 * `${VITE_APP_URL}/app/callback`, and keep the refresh token in the
 * Keychain or Keystore. The access token stays in memory only.
 */

const CLIENT_ID = 'olauda-native';
const SCOPE = 'openid email offline_access';
const ISSUER: string = import.meta.env.VITE_AUTH_URL;

// The debug build installs beside the store app under an id of its own and
// comes back on a link of its own, so neither catches the other's sign-ins.
// Both carry the same web build; the app id tells them apart.
const DEBUG_APP_ID = 'com.olauda.app.debug';
const CALLBACK_PATH = '/app/callback';
const DEBUG_CALLBACK_PATH = '/app/debug/callback';

let callbackPath: Promise<string> | null = null;

function ownCallbackPath(): Promise<string> {
  callbackPath ??= App.getInfo().then(({ id }) =>
    id === DEBUG_APP_ID ? DEBUG_CALLBACK_PATH : CALLBACK_PATH,
  );
  return callbackPath;
}

async function redirectUri(): Promise<string> {
  return `${import.meta.env.VITE_APP_URL}${await ownCallbackPath()}`;
}

const REFRESH_TOKEN_KEY = 'session.refresh-token';
const PENDING_SIGN_IN_KEY = 'session.pending-sign-in';
const SIGNED_OUT_KEY = 'session.signed-out';

// An access token is renewed this long before it expires, so a request
// never leaves with one that expires on the way.
const EXPIRY_MARGIN_MS = 30_000;
const UNAUTHORIZED = 401;

interface PendingSignIn {
  state: string;
  verifier: string;
  returnTo: string;
}

interface TokenSet {
  access_token: string;
  expires_in: number;
  refresh_token?: string | null;
}

let accessToken: { value: string; renewAt: number } | null = null;
let refreshInFlight: Promise<string> | null = null;

async function readStored<T>(key: string): Promise<T | null> {
  try {
    return ((await SecureStorage.get(key)) as T | null) ?? null;
  } catch {
    return null;
  }
}

async function keep(tokens: TokenSet): Promise<string> {
  accessToken = {
    value: tokens.access_token,
    renewAt: Date.now() + tokens.expires_in * 1000 - EXPIRY_MARGIN_MS,
  };
  // The server rotates the refresh token on every use; only the newest one
  // is accepted again.
  if (tokens.refresh_token) {
    await SecureStorage.set(REFRESH_TOKEN_KEY, tokens.refresh_token);
  }
  return tokens.access_token;
}

async function forgetTokens(): Promise<void> {
  accessToken = null;
  await SecureStorage.remove(REFRESH_TOKEN_KEY).catch(() => false);
}

/** A refusal the app treats like the web app's ended session. */
const sessionEnded = (): ApiError =>
  new ApiError(UNAUTHORIZED, {
    error: 'The session ended.',
    code: 'AUTH_REQUIRED',
  });

export interface NativeSignInOptions {
  signUp: boolean;
  returnTo: string;
}

/** Opens the auth client in the system browser. */
export async function signInNatively({
  signUp,
  returnTo,
}: NativeSignInOptions): Promise<void> {
  const pending: PendingSignIn = {
    state: randomUrlSafe(),
    verifier: randomUrlSafe(),
    returnTo,
  };
  // Kept outside memory: Android may end the app while the browser is open.
  await SecureStorage.set(PENDING_SIGN_IN_KEY, { ...pending });

  // After signing out, the browser's own sign-in at the auth client must not
  // let the next person in without asking.
  const prompt = signUp
    ? 'create'
    : (await readStored<boolean>(SIGNED_OUT_KEY))
      ? 'login'
      : undefined;

  const url = new URL('/authorize', ISSUER);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: await redirectUri(),
    scope: SCOPE,
    state: pending.state,
    code_challenge: await codeChallenge(pending.verifier),
    code_challenge_method: 'S256',
    ...(prompt ? { prompt } : {}),
  }).toString();

  await Browser.open({ url: url.toString() });
}

export type NativeSignInResult =
  { ok: true; returnTo: string } | { ok: false; reason: string };

/**
 * Finishes a sign-in the callback link brought back, or says why it can't.
 * The state ties the answer to the request this app made; the issuer is
 * checked against mix-ups (RFC 9207).
 */
async function completeSignIn(link: URL): Promise<NativeSignInResult> {
  const pending = await readStored<PendingSignIn>(PENDING_SIGN_IN_KEY);
  await SecureStorage.remove(PENDING_SIGN_IN_KEY).catch(() => false);

  const params = link.searchParams;
  if (!pending || params.get('state') !== pending.state) {
    return { ok: false, reason: 'expired' };
  }
  const error = params.get('error');
  if (error) return { ok: false, reason: error };

  const code = params.get('code');
  if (!code || params.get('iss') !== ISSUER) {
    return { ok: false, reason: 'invalid_response' };
  }

  try {
    const tokens = await unwrap(
      authApi.POST('/token', {
        body: {
          grant_type: 'authorization_code',
          client_id: CLIENT_ID,
          code,
          code_verifier: pending.verifier,
          redirect_uri: await redirectUri(),
        },
        ...asForm,
      }),
    );
    await keep(tokens);
    await SecureStorage.remove(SIGNED_OUT_KEY).catch(() => false);
    return { ok: true, returnTo: pending.returnTo };
  } catch {
    return { ok: false, reason: 'expired' };
  }
}

/** Handles every callback link the app is opened with. */
export function listenForSignIn(
  onResult: (result: NativeSignInResult) => void,
): void {
  void App.addListener('appUrlOpen', ({ url }) => {
    const link = new URL(url);
    void ownCallbackPath().then(async (callbackPath) => {
      if (link.pathname !== callbackPath) return;
      void Browser.close().catch(() => undefined);
      onResult(await completeSignIn(link));
    });
  });
}

async function refreshTokens(): Promise<string> {
  const refreshToken = await readStored<string>(REFRESH_TOKEN_KEY);
  if (!refreshToken) throw sessionEnded();

  const { data, response } = await authApi.POST('/token', {
    body: {
      grant_type: 'refresh_token',
      client_id: CLIENT_ID,
      refresh_token: refreshToken,
    },
    ...asForm,
  });
  if (data) return keep(data);

  // Only a refused grant ends the session; anything else (offline, a
  // restart) leaves the refresh token valid for the next attempt.
  if (response.status === 400) {
    await forgetTokens();
    throw sessionEnded();
  }
  throw new ApiError(response.status, undefined);
}

/**
 * Renews the access token with the stored refresh token. Concurrent callers
 * share one refresh: a refresh token is only accepted once.
 */
export function refreshNativeSession(): Promise<string> {
  refreshInFlight ??= refreshTokens().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/**
 * The access token for the next request, or `null` without a session. An
 * expiring one is renewed first; a failed renewal leaves the request to
 * answer 401, which the client handles like any expired session.
 */
export async function nativeAccessToken(): Promise<string | null> {
  if (accessToken && Date.now() < accessToken.renewAt) {
    return accessToken.value;
  }
  if (!(await readStored<string>(REFRESH_TOKEN_KEY))) return null;
  return refreshNativeSession().catch(() => null);
}

/** Ends the session at the authorization server and forgets its tokens. */
export async function signOutNatively(): Promise<void> {
  const refreshToken = await readStored<string>(REFRESH_TOKEN_KEY);
  await forgetTokens();
  await SecureStorage.set(SIGNED_OUT_KEY, true).catch(() => undefined);
  if (!refreshToken) return;

  // RFC 7009: revoking the refresh token ends its whole family.
  await authApi
    .POST('/revoke', {
      body: { token: refreshToken, client_id: CLIENT_ID },
      ...asForm,
    })
    .catch(() => undefined);
}
