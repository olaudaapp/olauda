<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import { useRouter } from 'vue-router';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import { useAdminNav } from '@/modules/admin/composables/useAdminNav';
import { ADMIN_TAB_PAGES } from '@/modules/admin/utils/adminPages';

const router = useRouter();
const hasSidebar = useIsSidebarViewport();
const { groups } = useAdminNav();

const listed = computed(() =>
  groups.value.map((group) => ({
    ...group,
    entries: group.entries.filter(
      ({ id }) => !ADMIN_TAB_PAGES.some((tab) => tab === id),
    ),
  })),
);

// The sidebar lists every page itself, also once the window grows wide.
watchEffect(() => {
  if (hasSidebar.value) void router.replace({ name: 'admin-overview' });
});
</script>

<template>
  <nav aria-label="More Pages" class="flex flex-col gap-6">
    <section v-for="(group, index) in listed" :key="index">
      <h2 v-if="group.label" class="mb-1 type-group">{{ group.label }}</h2>
      <div class="list-bleed">
        <BaseList
          v-for="(entry, position) in group.entries"
          :key="entry.id"
          :icon="entry.icon"
          :label="entry.label"
          :to="entry.to"
          :separator="position < group.entries.length - 1"
        >
          <template v-if="entry.count" #value>
            <span :class="{ 'font-semibold text-danger': entry.urgent }">{{
              entry.count
            }}</span>
          </template>
        </BaseList>
      </div>
    </section>
  </nav>
</template>
