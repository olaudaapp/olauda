import api, { unwrap } from '@/api/client';
import { isNativeApp } from '@/api/platform';
import type { AccountAction } from '@/api/schema';
import { useTheme } from '@/common/composables/useTheme';
import i18n from '@/i18n';
import { pageRestored } from './pageRestore';
import type { PendingReauthAction } from './pendingReauth';

/**
 * How an account action ended. The authorization server's pages name it,
 * so both sides spell it the same.
 */
export type AccountActionOutcome = 'done' | 'cancelled';

/** Query parameters under which the outcome comes back in a link. */
export const ACCOUNT_ACTION_PARAMS = ['accountAction', 'outcome'] as const;
const [ACTION_PARAM, OUTCOME_PARAM] = ACCOUNT_ACTION_PARAMS;

export interface OpenAccountActionOptions {
  /** Names the interrupted action when confirming identity, so the auth page can explain why. */
  intent?: PendingReauthAction['kind'];
}

/**
 * Hands a security change to the authorization server, whose page takes
 * whatever the user enters for it (a password, a code, a passkey, Google),
 * so none of it passes the app or the API. Resolves with how the user left
 * the page.
 *
 * The web app goes there in the same tab, as for signing in: a separate
 * window gets blocked, opens as a tab on phones anyway and can lose its opener
 * to cross-origin isolation. The page brings the user back to where they
 * were, with the outcome in the address (`linkOutcome`). The native apps
 * open the system's browser for signing in, which hands the outcome straight
 * back.
 */
export function openAccountAction(
  action: AccountAction,
  options: OpenAccountActionOptions = {},
): Promise<AccountActionOutcome> {
  return isNativeApp
    ? openNatively(action, options)
    : openInPlace(action, options);
}

async function requestLink(
  action: AccountAction,
  returnUrl: string,
  options: OpenAccountActionOptions,
): Promise<string> {
  const { url } = await unwrap(
    api.POST('/auth/account-actions', {
      body: { action, returnUrl },
    }),
  );
  return withDisplayHints(url, options);
}

/** Appends theme, language, and optional confirmation intent so the auth origin matches the app. */
function withDisplayHints(
  rawUrl: string,
  options: OpenAccountActionOptions,
): string {
  const target = new URL(rawUrl, window.location.origin);
  target.searchParams.set('theme', useTheme().selectedThemeMode.value);
  target.searchParams.set('lang', i18n.global.locale.value);
  if (options.intent) {
    target.searchParams.set('intent', options.intent);
  }
  return target.toString();
}

/** Current address without stale outcome params from an earlier round trip. */
function cleanReturnUrl(): string {
  const url = new URL(window.location.href);
  for (const param of ACCOUNT_ACTION_PARAMS) url.searchParams.delete(param);
  return url.toString();
}

/** Leaves for the page. Settles only for a user who goes back from it. */
async function openInPlace(
  action: AccountAction,
  options: OpenAccountActionOptions,
): Promise<AccountActionOutcome> {
  window.location.assign(await requestLink(action, cleanReturnUrl(), options));
  await pageRestored();
  return 'cancelled';
}

async function openNatively(
  action: AccountAction,
  options: OpenAccountActionOptions,
): Promise<AccountActionOutcome> {
  const { callbackUrl, openAuthSession } = await import('@/api/nativeSession');
  const returned = await openAuthSession(
    await requestLink(action, await callbackUrl(), options),
  );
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
