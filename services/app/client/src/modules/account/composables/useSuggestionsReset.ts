import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { everyGroupsSuggestions } from '@/modules/overview/utils/suggestionQueries';

/**
 * Forgets what suggestions learned about the member, such as that they keep
 * hiding them, so they start over in every group.
 */
export function useSuggestionsReset() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();

  const reset = useMutation({
    mutationFn: () => unwrap(api.DELETE('/user/suggestions')),
    onSuccess: () => toast(t('account.success.reset_suggestions')),
    onError: (err) =>
      toast.error(apiErrorMessage(err, t('account.errors.reset_suggestions'))),
    onSettled: () => queryClient.invalidateQueries(everyGroupsSuggestions),
  });

  return {
    resetSuggestions: () => reset.mutate(),
    resetting: reset.isPending,
  };
}
