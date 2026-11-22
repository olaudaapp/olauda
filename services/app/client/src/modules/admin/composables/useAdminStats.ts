import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import {
  clientStatsQuery,
  dailyActivityQuery,
  weeklyRhythmQuery,
} from '@/modules/admin/utils/adminQueries';

/** How the platform was used over the last weeks. */
export function useAdminStats() {
  const { t } = useI18n();

  const dailyQuery = useQuery(dailyActivityQuery());
  const rhythmQuery = useQuery(weeklyRhythmQuery());
  const clientsQuery = useQuery(clientStatsQuery());

  const queries = [dailyQuery, rhythmQuery, clientsQuery];

  // The parts usually fail together, which is told once.
  useLoadErrorToast(
    {
      error: computed(() => queries.find((q) => q.error.value)?.error.value),
      isLoadingError: computed(() =>
        queries.some((q) => q.isLoadingError.value),
      ),
      isSuccess: computed(() => queries.every((q) => q.isSuccess.value)),
    },
    (error) => apiErrorMessage(error, t('admin.errors.load_stats')),
  );

  return {
    dailyActivity: computed(() => dailyQuery.data.value ?? []),
    weeklyRhythm: computed(() => rhythmQuery.data.value ?? null),
    clientStats: computed(() => clientsQuery.data.value ?? null),
    loadingStats: dailyQuery.isPending,
    /** The daily figures most charts show could not be loaded. */
    statsFailed: dailyQuery.isLoadingError,
    reloadStats: () => Promise.all(queries.map((q) => q.refetch())),
  };
}
