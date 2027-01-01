import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { Concern } from '@/modules/admin/types';
import type { AdminPageId } from '@/modules/admin/utils/adminPages';
import {
  adminStatsQuery,
  attentionQuery,
} from '@/modules/admin/utils/adminQueries';

/**
 * What needs a look anywhere in the superadmin area, for the overview's list,
 * the navigation's counts and the figures a page marks. The API decides what
 * does, as it also alerts superadmins who are elsewhere.
 */
export function useAdminAttention() {
  const query = useQuery(attentionQuery());
  const stats = useQuery(adminStatsQuery());

  const items = computed(() => query.data.value ?? []);

  return {
    query,
    items,
    /** Whether a figure is one that needs a look. */
    needsLook: (concern: Concern) =>
      items.value.some((item) => item.concern === concern),
    /** How many faults a page is about. */
    faultCount: (page: AdminPageId) =>
      items.value.filter((item) => item.urgent && item.area === page).length,
    reportCount: computed(() => stats.data.value?.reportCount ?? 0),
  };
}
