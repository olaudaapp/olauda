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
  if (controls?.shutdown) {
    return {
      title: 'admin.overview.banner.shutdown.title',
      description: 'admin.overview.banner.shutdown.description',
      icon: Ban,
    };
  }
  if (controls?.registrationPaused) {
    return {
      title: 'admin.overview.banner.registration_paused.title',
      description: 'admin.overview.banner.registration_paused.description',
      icon: UserX,
    };
  }
  return null;
});
</script>

<template>
  <RouterLink
    v-if="banner"
    :to="{ name: 'admin-access' }"
    role="alert"
    class="flex items-center gap-4 rounded-2xl px-5 py-3 text-danger hover-fill"
  >
    <component :is="banner.icon" class="shrink-0" :size="32" />
    <span class="flex flex-col gap-1 min-w-0">
      <span class="font-display text-2xl font-bold">{{ t(banner.title) }}</span>
      <span class="text-base text-on-ghost">{{ t(banner.description) }}</span>
    </span>
    <ChevronRight class="ml-auto shrink-0" :size="24" aria-hidden="true" />
  </RouterLink>
</template>
