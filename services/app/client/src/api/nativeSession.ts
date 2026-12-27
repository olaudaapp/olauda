import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import authApi, { asForm } from './authClient';
import api, { unwrap } from './client';
import { ApiError } from './errors';
import { codeChallenge, randomUrlSafe } from './pkce';
import { appVersion, clientPlatform } from './platform';

/**
 * The native apps' session. They are a public OAuth client (`olauda-native`):
 * they sign in with an authorization code and PKCE in the system's browser
 * for signing in (RFC 8252), which hands the App/Universal Link
 * `${VITE_APP_URL}/app/callback` straight back, and keep the refresh token
 * in the Keychain or Keystore. The access token stays in memory only.
 */

const CLIENT_ID = 'olauda-native';
const SCOPE = 'openid email offline_access';
const ISSUER: string = import.meta.env.VITE_AUTH_URL;

/** Sent with every token request, so superadmins see which app a session is. */
const APP_BUILD = {
  client_platform: clientPlatform,
  client_version: appVersion,
};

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

/**
 * The link the system's browser hands back to this app: where a sign-in
 * and an account action return.
 */
export async function callbackUrl(): Promise<string> {
  return `${import.meta.env.VITE_APP_URL}${await ownCallbackPath()}`;
}

interface AuthSessionPlugin {
  /**
   * Opens `url` in the system's browser for signing in (iOS:
   * ASWebAuthenticationSession, Android: Auth Tab, else a Custom Tab) and
   * resolves with the link it reached on `host` and `path`, or with `null`
   * once the user closed it.
   */
  start(options: {
    url: string;
    host: string;
    path: string;
  }): Promise<{ url: string | null }>;
}

// Native code of the app itself (ios/App/App/AuthSessionPlugin.swift,
// android/app/src/main/java/com/olauda/app/AuthSessionPlugin.java).
const AuthSession = registerPlugin<AuthSessionPlugin>('AuthSession');

// Set while the browser is open, so the same link reaching the app as an
// App Link as well is not handled twice.
let sessionOpen = false;

/**
 * Opens a page of the authorization server and resolves with the callback
 * link it returned to, or `null` once the user closed it.
 */
export async function openAuthSession(url: string): Promise<URL | null> {
  const callback = new URL(await callbackUrl());
  sessionOpen = true;
  try {
    const result = await AuthSession.start({
      url,
      host: callback.host,
      path: callback.pathname,
    });
    return result.url ? new URL(result.url) : null;
  } finally {
    sessionOpen = false;
  }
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
  await import('./nativePush')
    .then(({ forgetPush }) => forgetPush())
    .catch(() => undefined);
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

/** Signs in at the auth client in the system's browser. */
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
    redirect_uri: await callbackUrl(),
    scope: SCOPE,
    state: pending.state,
    code_challenge: await codeChallenge(pending.verifier),
    code_challenge_method: 'S256',
    ...(prompt ? { prompt } : {}),
  }).toString();

  const returned = await openAuthSession(url.toString());
  if (returned) await deliver(returned);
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
          redirect_uri: await callbackUrl(),
          ...APP_BUILD,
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

export interface AppLinkHandlers {
  onSignIn: (result: NativeSignInResult) => void;
  /** Any other link that opened the app. */
  onLink: (link: URL) => void;
}

let linkHandlers: AppLinkHandlers | null = null;

/** Finishes a sign-in a callback link brought back; hands on any other link. */
async function deliver(link: URL): Promise<void> {
  if (link.pathname !== (await ownCallbackPath())) {
    linkHandlers?.onLink(link);
    return;
  }
  // An account action returns here as well; `openAccountAction` reads the
  // outcome.
  if (!link.searchParams.has('state')) return;
  linkHandlers?.onSignIn(await completeSignIn(link));
}

/**
 * Handles every link that opens the app: a sign-in that comes back, through
 * the browser for signing in or as an App Link when Android ended the app
 * while the browser was open, and the links people share. One listener takes
 * them all: the link that launched the app goes only to the first.
 */
export function listenForAppLinks(handlers: AppLinkHandlers): void {
  linkHandlers = handlers;
  void App.addListener('appUrlOpen', ({ url }) => {
    if (sessionOpen) return;
    // Any app can open a link to this one, so it may not be an address.
    let link: URL;
    try {
      link = new URL(url);
    } catch {
      return;
    }
    void deliver(link);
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
      ...APP_BUILD,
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
  // Revoking the session also removes its registration. An offline device
  // must still erase the local key if the API cannot be reached.
  if (accessToken && Date.now() < accessToken.renewAt) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    await api
      .DELETE('/user/push', { signal: controller.signal })
      .catch(() => undefined)
      .finally(() => clearTimeout(timeout));
  }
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
