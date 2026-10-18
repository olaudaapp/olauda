<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { Activity, ScrollText, SlidersHorizontal } from '@lucide/vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const sections = computed(() => [
  {
    id: 'admin-health',
    label: t('admin.nav.health'),
    icon: markRaw(Activity),
  },
  {
    id: 'admin-log',
    label: t('admin.nav.log'),
    icon: markRaw(ScrollText),
  },
  {
    id: 'admin-controls',
    label: t('admin.nav.controls'),
    icon: markRaw(SlidersHorizontal),
  },
]);

// Kept as it was while a page opened from the kept-alive log shows in front.
const activeSection = computed<string>((previous) => {
  const name = String(route.name);
  return sections.value.some((section) => section.id === name)
    ? name
    : (previous ?? 'admin-health');
});
</script>

<template>
  <BasePageHeader>{{ t('admin.system.title') }}</BasePageHeader>
  <nav :aria-label="t('admin.system.title')" class="mb-5">
    <BaseTabs
      :items="sections"
      :active-id="activeSection"
      @change="(name) => router.push({ name })"
    />
  </nav>

  <RouterView v-slot="{ Component }">
    <KeepAlive :include="['AdminLogPage']">
      <component :is="Component" />
    </KeepAlive>
  </RouterView>
</template>
