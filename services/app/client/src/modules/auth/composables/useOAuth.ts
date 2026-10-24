import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import api, { unwrap } from '@/api/client';
import { useToast } from '@/common/composables/useToast';
import { accountActionFinished } from '@/modules/account/composables/useAccountAction';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  ACCOUNT_ACTION_PARAMS,
  linkOutcome,
  type ReturnedAccountAction,
} from '@/modules/auth/utils/accountActions';

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * The reasons a sign-in comes back with that the user can act on. Any other
 * reason is a failure on the way and gets the generic message.
 */
const REASON_KEYS: Partial<Record<string, string>> = {
  session_expired: 'auth.errors.session_expired',
  expired: 'auth.errors.session_expired',
};

// The user cancelled on Google's side, which is their choice and no error.
const CANCELLED = 'access_denied';

/**
 * What comes back to the app from the authorization server in the address:
 * a sign-in that failed, or an account action the app left for in place.
 * Also unlinking Google, which takes nothing the user enters.
 */
export function useOAuth() {
  const { t } = useI18n();
  const router = useRouter();

  function showRedirectError(reason: string | null, fallbackKey: string): void {
    if (reason === CANCELLED) return;
    useToast().error(t((reason && REASON_KEYS[reason]) || fallbackKey));
  }

  // Stripped through the router: a raw history.replaceState would be undone
  // when the pending initial navigation commits its own URL.
  async function stripParams(params: readonly string[]): Promise<void> {
    await router.isReady();
    const query = { ...router.currentRoute.value.query };
    for (const param of params) delete query[param];
    await router.replace({ query });
  }

  /**
   * Back from an account action the browser kept out of its own window. A
   * confirmation lost the action that asked for it with the page, so the
   * user repeats it.
   */
  async function returnFromAccountAction({
    action,
    outcome,
  }: ReturnedAccountAction): Promise<void> {
    await stripParams(ACCOUNT_ACTION_PARAMS);
    if (outcome !== 'done') return;
    if (action === 'confirm') {
      useToast().info(t('auth.notices.reauth_confirmed'));
    } else {
      await accountActionFinished(action);
    }
  }

  // The backend redirect is a full page load, so App calls this exactly once
  // with the landing URL, before the router has resolved or redirected it.
  function handleOAuthReturn(): void {
    const returned = linkOutcome(new URL(window.location.href));
    if (returned) {
      void returnFromAccountAction(returned);
      return;
    }

    // A sign-in that failed on its way back from the auth client. One that
    // succeeded opened the page it was for directly.
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'error') {
      void stripParams(['auth', 'reason']);
      reportSignInFailure(params.get('reason'));
    }
  }

  /** Tells why a sign-in at the auth client didn't get the user into the app. */
  function reportSignInFailure(reason: string | null): void {
    if (reason === 'shutdown') {
      void router.replace({ name: 'maintenance' });
    } else {
      showRedirectError(reason, 'auth.errors.sign_in');
    }
  }

  async function unlinkGoogleAccount(): Promise<ActionResult> {
    try {
      await unwrap(api.DELETE('/auth/google/unlink'));
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: authErrorMessage(err, t('auth.errors.unlink_google')),
      };
    }
  }

  return {
    handleOAuthReturn,
    reportSignInFailure,
    unlinkGoogleAccount,
  };
}
