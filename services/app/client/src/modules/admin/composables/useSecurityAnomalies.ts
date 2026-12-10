import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import type { AnomalyRange } from '@/modules/admin/types';
import { securityAnomaliesQuery } from '@/modules/admin/utils/adminQueries';
import { useRouteQueryState } from './useRouteQueryState';

export const ANOMALY_RANGES: readonly AnomalyRange[] = ['24h', '7d'];

export function isAnomalyRange(value: string): value is AnomalyRange {
  return ANOMALY_RANGES.some((range) => range === value);
}

/** Failed sign-ins over the window the URL names, polled while shown. */
export function useSecurityAnomalies() {
  const { t } = useI18n();
  const { params, setParams } = useRouteQueryState<{ range: AnomalyRange }>({
    defaults: { range: '24h' },
    rules: { range: ANOMALY_RANGES },
  });

  const range = computed(() => params.value.range);
  // Another range keeps the figures on screen until it arrived.
  const query = useQuery(
    computed(() => ({
      ...securityAnomaliesQuery(range.value),
      placeholderData: keepPreviousData,
    })),
  );

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.security.errors.load')),
  );

  return {
    range,
    setRange: (next: AnomalyRange) => setParams({ range: next }),
    anomalies: computed(() => query.data.value ?? null),
    loading: computed(() => query.isPending.value),
    failed: computed(() => query.isError.value && !query.data.value),
    load: () => void query.refetch(),
  };
}
