import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import type { ErrorCode } from '@/api/schema';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import type { MetricsRange } from '@/modules/admin/types';
import { serverMetricsQuery } from '@/modules/admin/utils/adminQueries';
import { useRouteQueryState } from './useRouteQueryState';

/** Why the metrics could not be loaded, told apart where an admin can act on it. */
type ServerMetricsFailure =
  'token_rejected' | 'server_not_found' | 'unreachable' | 'load';

const FAILURE_BY_CODE: Partial<Record<ErrorCode, ServerMetricsFailure>> = {
  HETZNER_TOKEN_REJECTED: 'token_rejected',
  HETZNER_SERVER_NOT_FOUND: 'server_not_found',
  HETZNER_UNREACHABLE: 'unreachable',
};

function failureOf(error: unknown): ServerMetricsFailure {
  const code = apiErrorCode(error);
  return (code && FAILURE_BY_CODE[code]) || 'load';
}

export const METRICS_RANGES: readonly MetricsRange[] = [
  '1h',
  '24h',
  '7d',
  '28d',
];
/**
 * The server's load as Hetzner measures it, over a window kept in the URL
 * query so a view survives reloads and can be linked.
 */
export function useServerMetrics() {
  const { t } = useI18n();
  const { params, setParams } = useRouteQueryState<{ range: MetricsRange }>({
    defaults: { range: '24h' },
    rules: { range: METRICS_RANGES },
  });

  // Another range keeps the charts on screen, dimmed, until it arrived.
  const query = useQuery(
    computed(() => ({
      ...serverMetricsQuery(params.value.range),
      placeholderData: keepPreviousData,
    })),
  );

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t(`admin.server.errors.${failureOf(error)}`)),
  );

  function load() {
    void query.refetch();
  }

  return {
    range: computed(() => params.value.range),
    metrics: computed(() => query.data.value ?? null),
    loading: query.isPlaceholderData,
    failed: computed(() => query.isError.value && !query.isFetching.value),
    setRange: (range: MetricsRange) => setParams({ range }, true),
    load,
  };
}
