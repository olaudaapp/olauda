import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import type { AccountActionOutcome } from '@/api/schema';
import { usePageRestore } from '@/common/composables/usePageRestore';
import { useToast } from '@/common/composables/useToast';
import { accountActionQuery } from '@/modules/account/utils/accountActionQueries';

const isExpired = (err: unknown) =>
  apiErrorCode(err) === 'ACCOUNT_ACTION_EXPIRED';

/**
 * The account action this page takes: its state, and how the page hands the
 * outcome back to the app.
 */
export function useAccountAction() {
  const { t } = useI18n();
  const router = useRouter();
  const query = useQuery(accountActionQuery());
  const leaving = ref(false);

  async function showExpired(): Promise<void> {
    await router.replace({ name: 'account-action-expired' });
  }

  /** Ends the action and goes back to the app, done or cancelled. */
  async function exit(outcome: AccountActionOutcome): Promise<void> {
    if (leaving.value) return;
    leaving.value = true;
    try {
      const { returnUrl } = await unwrap(
        api.POST('/auth/account-action/exit', { body: { outcome } }),
      );
      // The link back to the app already carries the outcome.
      window.location.assign(returnUrl);
    } catch (err: unknown) {
      leaving.value = false;
      if (isExpired(err)) {
        await showExpired();
        return;
      }
      useToast().error(apiErrorMessage(err, t('account.errors.return')));
    }
  }
  // The action may have moved on or ended since the page was left.
  usePageRestore(async () => {
    await query.refetch();
    leaving.value = false;
  });

  /**
   * Handles a step's failure the page as a whole has to answer: an action
   * that expired meanwhile. `true` when it did.
   */
  async function expiredOn(err: unknown): Promise<boolean> {
    if (!isExpired(err)) return false;
    await showExpired();
    return true;
  }

  return {
    state: computed(() => query.data.value),
    loading: query.isPending,
    expired: computed(() => isExpired(query.error.value)),
    loadFailed: query.isError,
    reload: () => query.refetch(),
    leaving,
    exit,
    expiredOn,
  };
}
