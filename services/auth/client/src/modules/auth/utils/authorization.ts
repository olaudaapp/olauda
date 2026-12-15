/**
 * The authorization request a sign-in at the auth client is for. The server
 * parks it and sends the browser here with its id; the id is kept for the
 * tab, so it survives the steps of a sign-in (the second factor, a sign-up,
 * a round trip to Google or Apple).
 */
const REQUEST_KEY = 'olauda:authorization-request';

/** Where the app lives, which starts every sign-in. */
const APP_URL: string = import.meta.env.VITE_APP_URL || '/';

function readStored(): string | null {
  try {
    return sessionStorage.getItem(REQUEST_KEY);
  } catch {
    return null;
  }
}

/** Keeps the request the current URL names, if it names one. */
export function rememberAuthorizationRequest(): void {
  const request = new URLSearchParams(window.location.search).get('request');
  if (!request) return;
  try {
    sessionStorage.setItem(REQUEST_KEY, request);
  } catch {
    // Without storage, the request is lost on the next page of the flow,
    // and the app starts a new one when it is opened.
  }
}

export function authorizationRequest(): string | null {
  return readStored();
}

/**
 * The app's page that starts a sign-in or sign-up, for a visitor who opened
 * the auth client's without an authorization request, such as from a
 * bookmark (OpenID Connect's login initiated by a third party). The app
 * starts one at `/authorize`, which answers a browser signed in here at once
 * and sends any other back to this page, now for the request. `null` when
 * the app's address is unknown or this origin, where going there would
 * only open this page again.
 */
export function appSignInStart(
  signUp: boolean,
  appUrl: string = APP_URL,
  currentOrigin: string = window.location.origin,
): string | null {
  let start: URL;
  try {
    start = new URL(signUp ? '/register' : '/login', appUrl);
  } catch {
    return null;
  }
  return start.origin === currentOrigin ? null : start.href;
}

/**
 * Hands the signed-in browser back to the authorization server, which
 * answers the request with a code for the app. Without a request (the tab
 * lost it, or a password reset began in the app's settings) the user goes
 * to the app, which then signs in without asking again.
 */
export function continueAuthorization(): void {
  const request = readStored();
  try {
    sessionStorage.removeItem(REQUEST_KEY);
  } catch {
    // Nothing to forget without storage.
  }

  window.location.assign(
    request
      ? `/authorize/resume?request=${encodeURIComponent(request)}`
      : APP_URL,
  );
}
