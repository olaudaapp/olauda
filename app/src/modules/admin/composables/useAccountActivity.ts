import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { accountActivityQuery } from '@/modules/admin/utils/adminQueries';

/** When all accounts last opened the app. */
export function useAccountActivity() {
  const { t } = useI18n();
  const query = useQuery(accountActivityQuery());

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.overview.errors.load')),
  );

  return { activity: computed(() => query.data.value ?? null) };
}
