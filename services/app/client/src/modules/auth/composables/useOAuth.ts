import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { AccountAction } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { accountActionFinished } from '@/modules/account/composables/useAccountAction';
import { downloadDataExportArchive } from '@/modules/account/composables/useDataExport';
import { accountKeys } from '@/modules/account/utils/accountQueries';
import { useLogout } from '@/modules/auth/composables/useLogout';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  ACCOUNT_ACTION_PARAMS,
  linkOutcome,
  type ReturnedAccountAction,
} from '@/modules/auth/utils/accountActions';
import {
  clearPendingReauth,
  consumePendingReauth,
  type PendingReauthAction,
} from '@/modules/auth/utils/pendingReauth';

type ActionResult = { ok: true } | { ok: false; error: string };

/** The providers an account links in the settings, as their account actions. */
export type LinkableProvider = Extract<AccountAction, 'google' | 'apple'>;

const UNLINK_FAILURE_KEYS: Record<LinkableProvider, string> = {
  google: 'account.errors.unlink_google',
  apple: 'account.errors.unlink_apple',
};

/** Unlinking takes nothing the user enters, so the app asks for it itself. */
function unlinkRequest(provider: LinkableProvider) {
  return provider === 'apple'
    ? api.DELETE('/auth/apple/unlink')
    : api.DELETE('/auth/google/unlink');
}

/**
 * The reasons a sign-in comes back with that the user can act on. Any other
 * reason is a failure on the way and gets the generic message.
 */
const REASON_KEYS: Partial<Record<string, string>> = {
  session_expired: 'auth.errors.session_expired',
  expired: 'auth.errors.session_expired',
};

// The user went back at the provider, which is their choice and no error.
const CANCELLED = 'access_denied';

/**
 * What comes back to the app from the authorization server in the address:
 * a sign-in that failed, or an account action the app left for in place.
 * Also unlinking Google or Apple, which takes nothing the user enters.
 */
export function useOAuth() {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const performLogout = useLogout();

  function showRedirectError(reason: string | null, fallbackKey: string): void {
    if (reason === CANCELLED) return;
    toast.error(t((reason && REASON_KEYS[reason]) || fallbackKey));
  }

  // Stripped through the router: a raw history.replaceState would be undone
  // when the pending initial navigation commits its own URL.
  async function stripParams(params: readonly string[]): Promise<void> {
    await router.isReady();
    const query = { ...router.currentRoute.value.query };
    for (const param of params) delete query[param];
    await router.replace({ query });
  }

  async function resumePendingAction(
    pending: PendingReauthAction,
  ): Promise<void> {
    const refreshAccount = () =>
      queryClient.invalidateQueries({ queryKey: accountKeys.all });

    try {
      switch (pending.kind) {
        case 'delete-account':
          await unwrap(api.DELETE('/auth/me'));
          toast(t('account.success.delete'));
          await performLogout();
          break;
        case 'remove-password':
          await unwrap(api.DELETE('/auth/password'));
          await refreshAccount();
          toast(t('account.success.remove_password'));
          break;
        case 'data-export':
          await downloadDataExportArchive();
          break;
        case 'deactivate-mfa':
          await unwrap(api.POST('/mfa/deactivate'));
          await refreshAccount();
          toast(t('account.success.turn_off_two_factor'));
          break;
        case 'unlink-google':
          await unwrap(unlinkRequest('google'));
          await refreshAccount();
          toast(t('account.success.unlink_google'));
          break;
        case 'unlink-apple':
          await unwrap(unlinkRequest('apple'));
          await refreshAccount();
          toast(t('account.success.unlink_apple'));
          break;
        case 'remove-passkey':
          await unwrap(
            api.DELETE('/passkeys/{id}', {
              params: { path: { id: pending.id } },
            }),
          );
          await refreshAccount();
          toast(t('account.success.remove_passkey'));
          break;
      }
    } catch (err: unknown) {
      const fallbacks: Record<PendingReauthAction['kind'], string> = {
        'delete-account': 'account.errors.delete',
        'remove-password': 'account.errors.remove_password',
        'data-export': 'account.errors.export_data',
        'deactivate-mfa': 'account.errors.turn_off_two_factor',
        'unlink-google': UNLINK_FAILURE_KEYS.google,
        'unlink-apple': UNLINK_FAILURE_KEYS.apple,
        'remove-passkey': 'account.errors.remove_passkey',
      };
      toast.error(apiErrorMessage(err, t(fallbacks[pending.kind])));
    }
  }

  /**
   * Back from an account action the web app left for. A confirmation finishes
   * the interrupted action automatically, or tells the user to retry if the
   * pending action is no longer in session storage.
   */
  async function returnFromAccountAction({
    action,
    outcome,
  }: ReturnedAccountAction): Promise<void> {
    await stripParams(ACCOUNT_ACTION_PARAMS);
    if (outcome !== 'done') {
      if (action === 'confirm') clearPendingReauth();
      return;
    }
    if (action === 'confirm') {
      const pending = consumePendingReauth();
      if (pending) {
        await resumePendingAction(pending);
      } else {
        toast(t('auth.notices.reauth_confirmed'));
      }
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

  async function unlinkProvider(
    provider: LinkableProvider,
  ): Promise<ActionResult> {
    try {
      await unwrap(unlinkRequest(provider));
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: authErrorMessage(err, t(UNLINK_FAILURE_KEYS[provider])),
      };
    }
  }

  return {
    handleOAuthReturn,
    reportSignInFailure,
    unlinkProvider,
  };
}
