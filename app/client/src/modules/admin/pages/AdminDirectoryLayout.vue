<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { Layers, ScrollText, UsersRound } from '@lucide/vue';
import type { UnderlineTab } from '@/common/components/BaseUnderlineTabs.vue';

const { t } = useI18n();
const route = useRoute();

const sections = computed<UnderlineTab[]>(() => [
  {
    id: 'admin-users',
    label: t('admin.users.title'),
    icon: markRaw(UsersRound),
    to: { name: 'admin-users' },
  },
  {
    id: 'admin-groups',
    label: t('admin.groups.title'),
    icon: markRaw(Layers),
    to: { name: 'admin-groups' },
  },
  {
    id: 'admin-log',
    label: t('admin.log.title'),
    icon: markRaw(ScrollText),
    to: { name: 'admin-log' },
  },
]);

// Kept as it was while a detail page shows in front of the kept-alive lists.
const activeSection = computed<string>((previous) => {
  const name = String(route.name);
  return sections.value.some((section) => section.id === name)
    ? name
    : (previous ?? 'admin-users');
});
</script>

<template>
  <BasePageHeader>{{ t('admin.directory.title') }}</BasePageHeader>
  <BaseUnderlineTabs
    :label="t('admin.directory.title')"
    :items="sections"
    :active-id="activeSection"
    class="mb-5"
  />

  <RouterView v-slot="{ Component }">
    <!-- Switching between the tabs keeps each one as it was left. -->
    <KeepAlive :include="['AdminUsersPage', 'AdminGroupsPage', 'AdminLogPage']">
      <component :is="Component" />
    </KeepAlive>
  </RouterView>
</template>
