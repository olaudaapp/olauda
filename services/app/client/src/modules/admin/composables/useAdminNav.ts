import { computed } from 'vue';
import type { Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import {
  ADMIN_PAGE_GROUPS,
  ADMIN_PAGES,
  type AdminPageId,
} from '@/modules/admin/utils/adminPages';
import { useAdminAttention } from './useAdminAttention';

/** A superadmin page as a navigation shows it. */
export interface AdminNavEntry {
  id: AdminPageId;
  label: string;
  icon: Component;
  to: RouteLocationRaw;
  /** What waits there or is wrong; nothing shows at zero. */
  count: number;
  /** Something is wrong, rather than work that waits. */
  urgent: boolean;
}

export interface AdminNavGroup {
  label?: string;
  entries: AdminNavEntry[];
}

/** The superadmin pages with what each has to report. */
export function useAdminNav() {
  const { faultCount, reportCount } = useAdminAttention();

  function entryOf(id: AdminPageId): AdminNavEntry {
    const { label, icon, route } = ADMIN_PAGES[id];
    const faults = faultCount(id);
    return {
      id,
      label,
      icon,
      to: { name: route },
      count: faults || (id === 'reports' ? reportCount.value : 0),
      urgent: faults > 0,
    };
  }

  const groups = computed<AdminNavGroup[]>(() =>
    ADMIN_PAGE_GROUPS.map(({ label, pages }) => ({
      label,
      entries: pages.map(entryOf),
    })),
  );

  return { groups };
}
