import { ref } from 'vue';
import { apiErrorMessage } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import type { AccountAction } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';
import { accountKeys } from '@/modules/account/utils/accountQueries';
import { openAccountAction } from '@/modules/auth/utils/accountActions';

const toast = useToast();

/**
 * Shows what a finished account action changed. The authorization server
 * tells every open screen as well; this one updates without waiting for it.
 * A password is not on screen, so it gets a message; anything else shows in
 * the settings.
 */
export async function accountActionFinished(action: string): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: accountKeys.all });
  if (action === 'password') {
    toast(i18n.global.t('account.success.save_password'));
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
      toast.error(
        apiErrorMessage(err, i18n.global.t('account.errors.start_change')),
      );
    } finally {
      running.value = null;
    }
  }

  return { running, run };
}
