import { computed } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import i18n from '@/i18n';
import {
  accountKeys,
  mfaStatusQuery,
} from '@/modules/account/utils/accountQueries';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { mfaFailure, type MfaResult } from '@/modules/auth/utils/mfaErrors';

/**
 * Two-factor authentication in the account settings: its status, and turning
 * it off. Turning it on and new recovery codes are account actions at the
 * authorization server.
 */
export function useMfaSettings() {
  const queryClient = useQueryClient();
  const status = useQuery(mfaStatusQuery());
  useLoadErrorToast(status, (error) =>
    apiErrorMessage(error, i18n.global.t('account.errors.load_two_factor')),
  );

  // Turning it off ends the other sessions and shows in the profile, so the
  // whole account is read again.
  const deactivate = useMutation({
    mutationFn: () => unwrap(api.POST('/mfa/deactivate')),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: accountKeys.all }),
  });

  async function deactivateMfa(): Promise<MfaResult> {
    try {
      await deactivate.mutateAsync();
      return { ok: true };
    } catch (err: unknown) {
      return mfaFailure(err, 'account.errors.turn_off_two_factor');
    }
  }

  return {
    statusLoaded: computed(() => status.data.value !== undefined),
    statusLoadFailed: status.isLoadingError,
    reloadStatus: () => status.refetch(),
    mfaEnabled: computed(() => status.data.value?.mfaEnabled ?? false),
    recoveryCodesLeft: computed(
      () => status.data.value?.recoveryCodesLeft ?? null,
    ),
    deactivateMfa,
  };
}
