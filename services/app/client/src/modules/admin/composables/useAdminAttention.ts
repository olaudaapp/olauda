import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import {
  accessControlsQuery,
  adminStatsQuery,
  backgroundJobsQuery,
  databasesQuery,
  emailQuotaQuery,
  securityAnomaliesQuery,
  serverMetricsQuery,
} from '@/modules/admin/utils/adminQueries';
import {
  ADMIN_PAGES,
  type AdminPageId,
} from '@/modules/admin/utils/adminPages';
import {
  attentionItems,
  type AttentionItem,
} from '@/modules/admin/utils/attention';

/**
 * What needs a look anywhere in the superadmin area, for the overview's list
 * and the navigation's counts. What cannot be loaded needs a look as well.
 */
export function useAdminAttention() {
  const now = useMinuteClock();

  const access = useQuery(accessControlsQuery());
  const security = useQuery(securityAnomaliesQuery('24h'));
  const metrics = useQuery(serverMetricsQuery('1h'));
  const jobs = useQuery(backgroundJobsQuery());
  const databases = useQuery(databasesQuery());
  const emails = useQuery(emailQuotaQuery());
  const stats = useQuery(adminStatsQuery());

  const sources = [
    { query: access, page: 'access' },
    { query: security, page: 'security' },
    { query: metrics, page: 'server' },
    { query: jobs, page: 'jobs' },
    { query: databases, page: 'databases' },
    { query: emails, page: 'emails' },
    { query: stats, page: 'reports' },
  ] as const;

  const unloaded = computed<AttentionItem[]>(() =>
    sources
      .filter(({ query }) => query.isLoadingError.value)
      .map(({ page }) => ({
        key: `unloaded-${page}`,
        page,
        to: { name: ADMIN_PAGES[page].route },
        title: `${ADMIN_PAGES[page].label} couldn’t be loaded`,
        urgent: true,
      })),
  );

  const items = computed(() => [
    ...unloaded.value,
    ...attentionItems(
      {
        access: access.data.value,
        security: security.data.value,
        metrics: metrics.data.value,
        jobs: jobs.data.value,
        databases: databases.data.value,
        emails: emails.data.value,
        stats: stats.data.value,
      },
      now.value,
    ),
  ]);

  /** How many faults a page is about. */
  const faultCount = (page: AdminPageId) =>
    items.value.filter((item) => item.urgent && item.page === page).length;

  return {
    items,
    /** Whether everything was checked, so an empty list means all is well. */
    checked: computed(() =>
      sources.every(({ query }) => !query.isPending.value),
    ),
    faultCount,
    reportCount: computed(() => stats.data.value?.reportCount ?? 0),
  };
}
