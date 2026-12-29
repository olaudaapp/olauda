import { computed, markRaw, type Component } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { BookUser, ChartLine, Home, Server, ShieldAlert } from '@lucide/vue';
import { usePendingTab } from '@/common/composables/usePendingTab';
import type { AdminNavItem, AdminTab } from '@/modules/admin/types';

export type AdminNavEntry = AdminNavItem & { icon: Component };

/** The superadmin tabs, shown in the app sidebar on wide screens and in the
 * admin tab bar below them. */
export function useAdminNav() {
  const route = useRoute();
  const router = useRouter();
  const { t } = useI18n();

  const navItems = computed<AdminNavEntry[]>(() => [
    {
      id: 'overview',
      name: 'super-admin',
      label: t('admin.overview.title'),
      icon: markRaw(Home),
    },
    {
      id: 'analytics',
      name: 'admin-analytics',
      label: t('admin.analytics.title'),
      icon: markRaw(ChartLine),
    },
    {
      id: 'directory',
      name: 'admin-users',
      label: t('admin.directory.title'),
      icon: markRaw(BookUser),
    },
    {
      id: 'moderation',
      name: 'admin-moderation',
      label: t('admin.moderation.title'),
      icon: markRaw(ShieldAlert),
    },
    {
      id: 'system',
      name: 'admin-system',
      label: t('admin.system.title'),
      icon: markRaw(Server),
    },
  ]);

  const { pendingTab, selectDuring } = usePendingTab<AdminTab>();
  const routeTab = computed(() => route.meta.adminTab ?? null);
  const activeTab = computed(() => pendingTab.value ?? routeTab.value);

  async function selectTab(id: string) {
    const item = navItems.value.find((i) => i.id === id);
    if (!item) return;
    const isSwitchingTab = routeTab.value !== item.id;
    await selectDuring(item.id, async () => {
      const failure = await router.push({ name: item.name });
      if (!failure && isSwitchingTab) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    });
  }

  return { navItems, activeTab, selectTab };
}
