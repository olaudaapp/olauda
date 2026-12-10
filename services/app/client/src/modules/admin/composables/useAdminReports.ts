import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { reportsQuery } from '@/modules/admin/utils/adminQueries';
import type { ReportListQuery, ReportStatus } from '@/modules/admin/types';
import { useRouteQueryState } from './useRouteQueryState';

export const REPORT_STATUSES: readonly ReportStatus[] = [
  'open',
  'upheld',
  'dismissed',
];

/**
 * The reports of one source, of the status the URL names: members' reports
 * or the files automatic screening flagged.
 */
export function useAdminReports(source: ReportListQuery['source']) {
  const { t } = useI18n();
  const { params, setParams } = useRouteQueryState<{ status: ReportStatus }>({
    defaults: { status: 'open' },
    rules: { status: REPORT_STATUSES },
  });

  const status = computed(() => params.value.status);
  const query = useQuery(
    computed(() => ({
      ...reportsQuery({ status: status.value, source }),
      placeholderData: keepPreviousData,
    })),
  );

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.reports.errors.load')),
  );

  return {
    status,
    setStatus: (next: ReportStatus) => setParams({ status: next }),
    reports: computed(() => query.data.value?.items ?? []),
    total: computed(() => query.data.value?.total ?? 0),
    loadingReports: computed(() => query.isPending.value),
  };
}
