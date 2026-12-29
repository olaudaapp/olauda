import { ref } from 'vue';
import { toastError } from '@/api/toastError';
import { queryClient } from '@/api/queryClient';
import type { AccountAction } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';
import { accountKeys } from '@/modules/account/utils/accountQueries';
import { openAccountAction } from '@/modules/auth/utils/accountActions';

const toast = useToast();

const ACTION_SUCCESS_KEYS: Partial<Record<string, string>> = {
  password: 'account.success.save_password',
  email: 'account.success.change_email',
  passkey: 'account.success.add_passkey',
  'two-factor': 'account.success.turn_on_two_factor',
  'recovery-codes': 'account.success.regenerate_recovery_codes',
  google: 'account.success.link_google',
  apple: 'account.success.link_apple',
};

/**
 * Shows what a finished account action changed. The authorization server
 * tells every open screen as well; this one updates without waiting for it.
 * Every action took the user away to the authorization server, so each gets a
 * brief confirmation on return.
 */
export async function accountActionFinished(action: string): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: accountKeys.all });
  const key = ACTION_SUCCESS_KEYS[action];
  if (key) {
    toast(i18n.global.t(key));
  }
}

/**
 * Starts a security change at the authorization server, which takes
 * whatever the user enters for it, from a click in the settings. The web app
 * leaves for its page and shows the change when it comes back
 * (`useOAuth`); a native app waits here for the outcome.
 */
export function useAccountAction() {
  const running = ref<AccountAction | null>(null);

  async function run(action: AccountAction): Promise<void> {
    if (running.value) return;
    running.value = action;
    try {
      if ((await openAccountAction(action)) === 'done') {
        await accountActionFinished(action);
      }
    } catch (err: unknown) {
      toastError(err, i18n.global.t('account.errors.start_change'));
    } finally {
      running.value = null;
    }
  }

  return { running, run };
}
