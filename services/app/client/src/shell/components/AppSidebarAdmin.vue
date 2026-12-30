<script setup lang="ts">
import { useId } from 'vue';
import { useAdminNav } from '@/modules/admin/composables/useAdminNav';
import type { AdminPageId } from '@/modules/admin/utils/adminPages';
import AppSidebarList from './AppSidebarList.vue';

const props = defineProps<{
  activePage: AdminPageId | null;
  /** Names the rows beside them, for the icon rail. */
  tooltips: boolean;
}>();

const { groups } = useAdminNav();
const headingId = useId();

type Group = (typeof groups.value)[number];

const activeIn = ({ entries }: Group) =>
  entries.find(({ id }) => id === props.activePage)?.id ?? null;
</script>

<!-- The superadmin pages, which take the place of the group's while one of them
     is on screen. -->
<template>
  <nav aria-label="Superadmin" class="flex shrink-0 flex-col">
    <template v-for="(group, index) in groups" :key="index">
      <h2
        v-if="group.label"
        :id="`${headingId}-${index}`"
        class="sidebar-label px-2.5 pt-5 pb-1.5 font-sans type-caption font-semibold tracking-normal"
      >
        {{ group.label }}
      </h2>
      <AppSidebarList
        role="group"
        :aria-labelledby="group.label && `${headingId}-${index}`"
        :entries="group.entries"
        :active-id="activeIn(group)"
        :selection-elsewhere="activeIn(group) === null"
        :tooltips="tooltips"
      >
        <template #trailing="{ entry }">
          <span
            v-if="entry.count"
            :class="{ 'font-semibold text-danger': entry.urgent }"
            >{{ entry.count }}</span
          >
        </template>
      </AppSidebarList>
    </template>
  </nav>
</template>
