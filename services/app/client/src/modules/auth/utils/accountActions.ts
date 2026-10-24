import api, { unwrap } from '@/api/client';
import { isNativeApp } from '@/api/platform';
import type { AccountAction, AccountActionReturn } from '@/api/schema';

/**
 * How an account action ended. The authorization server's pages name it,
 * so both sides spell it the same.
 */
export type AccountActionOutcome = 'done' | 'cancelled';

/** The authorization server's pages, the only ones an outcome comes from. */
const authOrigin = (): string =>
  new URL(import.meta.env.VITE_AUTH_URL || '/', window.location.origin).origin;

/** What the page of an account action posts to the window that opened it. */
const ACCOUNT_ACTION_MESSAGE = 'olauda:account-action';

const WINDOW_NAME = 'olauda-account-action';
const WINDOW_FEATURES = 'popup,width=480,height=720';
/** How often a waiting app checks whether the user closed the window. */
const CLOSED_POLL_MS = 500;

/** Query parameters under which the outcome comes back in a link. */
export const ACCOUNT_ACTION_PARAMS = ['accountAction', 'outcome'] as const;
const [ACTION_PARAM, OUTCOME_PARAM] = ACCOUNT_ACTION_PARAMS;

/**
 * Hands a security change to the authorization server, whose page takes
 * whatever the user enters for it (a password, a code, a passkey, Google or
 * Apple), so none of it passes the app or the API. Resolves with how the user left
 * the page.
 *
 * The web app opens the page in a window of its own, opened right away so
 * the click that asked for it lets it open; if the browser blocks it anyway,
 * the app itself goes there and the page brings the user back to where they
 * were. The native apps open the system's browser for signing in, which
 * hands the outcome straight back.
 */
export function openAccountAction(
  action: AccountAction,
): Promise<AccountActionOutcome> {
  if (isNativeApp) return openNatively(action);

  const popup = window.open('about:blank', WINDOW_NAME, WINDOW_FEATURES);
  if (!popup) return openInPlace(action);
  return openInPopup(action, popup);
}

function requestLink(
  action: AccountAction,
  returnTo: AccountActionReturn,
): Promise<string> {
  return unwrap(
    api.POST('/auth/account-actions', { body: { action, returnTo } }),
  ).then(({ url }) => url);
}

async function openInPopup(
  action: AccountAction,
  popup: Window,
): Promise<AccountActionOutcome> {
  try {
    popup.location.href = await requestLink(action, { to: 'opener' });
  } catch (err: unknown) {
    popup.close();
    throw err;
  }
  return outcomeFrom(popup);
}

/** Waits for the page's message, or for the user to close its window. */
function outcomeFrom(popup: Window): Promise<AccountActionOutcome> {
  const origin = authOrigin();
  return new Promise((resolve) => {
    const settle = (outcome: AccountActionOutcome) => {
      window.removeEventListener('message', onMessage);
      clearInterval(closedCheck);
      resolve(outcome);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== popup) return;
      const outcome = messageOutcome(event.data);
      if (outcome) settle(outcome);
    };
    const closedCheck = setInterval(() => {
      if (popup.closed) settle('cancelled');
    }, CLOSED_POLL_MS);
    window.addEventListener('message', onMessage);
  });
}

/** The outcome a message of the page names, or `null` for anything else. */
export function messageOutcome(data: unknown): AccountActionOutcome | null {
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;
  if (message.type !== ACCOUNT_ACTION_MESSAGE) return null;
  return asOutcome(message.outcome);
}

/**
 * Leaves for the page; the outcome comes back in the address of the next
 * page load (`linkOutcome`). The promise never settles, since the page
 * leaves.
 */
async function openInPlace(
  action: AccountAction,
): Promise<AccountActionOutcome> {
  window.location.assign(
    await requestLink(action, { to: 'link', url: window.location.href }),
  );
  return new Promise(() => {});
}

async function openNatively(
  action: AccountAction,
): Promise<AccountActionOutcome> {
  const { callbackUrl, openAuthSession } = await import('@/api/nativeSession');
  const url = await requestLink(action, {
    to: 'link',
    url: await callbackUrl(),
  });
  const returned = await openAuthSession(url);
  return (returned && linkOutcome(returned)?.outcome) ?? 'cancelled';
}

export interface ReturnedAccountAction {
  action: string;
  outcome: AccountActionOutcome;
}

/** The account action a link brings back, if it brings one. */
export function linkOutcome(url: URL): ReturnedAccountAction | null {
  const action = url.searchParams.get(ACTION_PARAM);
  const outcome = asOutcome(url.searchParams.get(OUTCOME_PARAM));
  return action && outcome ? { action, outcome } : null;
}

function asOutcome(value: unknown): AccountActionOutcome | null {
  return value === 'done' || value === 'cancelled' ? value : null;
}
