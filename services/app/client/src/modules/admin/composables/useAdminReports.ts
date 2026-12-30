import { computed } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { reportsQuery } from '@/modules/admin/utils/adminQueries';
import type { ReportSource, ReportStatus } from '@/modules/admin/types';
import { useRouteQueryState } from './useRouteQueryState';

export const REPORT_STATUSES: readonly ReportStatus[] = [
  'open',
  'upheld',
  'dismissed',
];
const SOURCES: readonly ReportSource[] = ['member', 'automatic'];

/** The reports of the status and source the URL names; no source means both. */
export function useAdminReports() {
  const { params, setParams } = useRouteQueryState<{
    status: ReportStatus;
    source: '' | ReportSource;
  }>({
    defaults: { status: 'open', source: '' },
    rules: { status: REPORT_STATUSES, source: SOURCES },
  });

  const query = useQuery(
    computed(() => ({
      ...reportsQuery({
        status: params.value.status,
        source: params.value.source || undefined,
      }),
      placeholderData: keepPreviousData,
    })),
  );

  return { params, setParams, query };
}
