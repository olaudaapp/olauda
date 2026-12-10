/**
 * The authorization request a sign-in at the auth client is for. The server
 * parks it and sends the browser here with its id; the id is kept for the
 * tab, so it survives the steps of a sign-in (the second factor, a sign-up,
 * a round trip to Google or Apple).
 */
const REQUEST_KEY = 'olauda:authorization-request';

/** Where the app lives, for a sign-in started at the auth client itself. */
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
 * Hands the signed-in browser back to the authorization server, which
 * answers the request with a code for the app. Without a request the user
 * signed in here directly and goes to the app, which then signs in without
 * asking again.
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
