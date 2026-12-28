<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { Ban, ChevronRight, UserX } from '@lucide/vue';
import { accessControlsQuery } from '@/modules/admin/utils/adminQueries';

const { t } = useI18n();
const query = useQuery(accessControlsQuery());

// Shutdown closes sign-ups as well, so it is the one worth telling.
const banner = computed(() => {
  const controls = query.data.value;
  if (controls?.shutdown) return { key: 'shutdown', icon: Ban };
  if (controls?.registrationPaused) {
    return { key: 'registration_paused', icon: UserX };
  }
  return null;
});
</script>

<template>
  <RouterLink
    v-if="banner"
    :to="{ name: 'admin-access' }"
    role="alert"
    class="flex items-center gap-4 rounded-2xl px-5 py-3 text-danger transition-hover hover:bg-ghost-hover active:bg-ghost-hover press:bg-ghost-press"
  >
    <component :is="banner.icon" class="shrink-0" :size="32" />
    <span class="flex flex-col gap-1 min-w-0">
      <span class="font-display text-2xl font-bold leading-tight">{{
        t(`admin.overview.banner.${banner.key}.title`)
      }}</span>
      <span class="text-base text-on-ghost">{{
        t(`admin.overview.banner.${banner.key}.description`)
      }}</span>
    </span>
    <ChevronRight class="ml-auto shrink-0" :size="24" aria-hidden="true" />
  </RouterLink>
</template>
