<script setup lang="ts">
import { computed, ref, useId, watch, type Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { ChevronDown } from '@lucide/vue';
import AppSidebarButton from './AppSidebarButton.vue';

export interface SidebarSectionPage {
  id: string;
  label: string;
  icon: Component;
  to: RouteLocationRaw;
}

const props = defineProps<{
  label: string;
  pages: SidebarSectionPage[];
  activePageId: string | null;
  expanded: boolean;
}>();

const listId = useId();
const hasActivePage = computed(() => props.activePageId !== null);
const open = ref(hasActivePage.value);

watch(hasActivePage, (active) => {
  if (active) open.value = true;
});
</script>

<template>
  <div
    class="group/section flex flex-col w-full"
    :data-open="open || undefined"
  >
    <BaseTooltip :content="label" placement="right" :disabled="expanded">
      <button
        type="button"
        :aria-expanded="open"
        :aria-controls="listId"
        class="group/header relative flex min-h-9 min-w-10 w-full items-center rounded-full px-2.5 py-2 text-on-ghost bg-transparent transition-hover cursor-pointer outline-none touch-target after:min-w-[calc(100%+24px)] press:scale-98"
        @click="open = !open"
      >
        <span
          class="sidebar-shift min-w-0 flex-1 overflow-hidden text-left"
          :class="{ 'translate-x-1.5': expanded }"
        >
          <span
            class="sidebar-fade block truncate pr-3 text-sm/5 font-semibold"
            :class="expanded ? 'opacity-100' : 'opacity-0 blur-xs'"
          >
            {{ label }}
          </span>
        </span>
        <span
          class="sidebar-shift flex w-5 shrink-0 items-center justify-center text-on-ghost-muted transition-hover group-hover/header:text-on-ghost"
          :class="{ '-translate-x-1.5': expanded }"
        >
          <ChevronDown
            :size="16"
            aria-hidden="true"
            class="transition-transform duration-200 ease-out motion-reduce:transition-none"
            :class="{ '-rotate-90': !open }"
          />
        </span>
      </button>
    </BaseTooltip>

    <!-- Rows of 0fr to 1fr animate the list's height without measuring it. -->
    <div
      :id="listId"
      class="grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-(--duration-sidebar-expand) ease-(--ease-sidebar-expand) group-data-open/section:grid-rows-[1fr] group-data-open/section:opacity-100 motion-reduce:transition-none"
      :inert="!open"
    >
      <ul :aria-label="label" class="flex min-h-0 flex-col overflow-hidden">
        <li v-for="page in pages" :key="page.id" class="flex flex-col">
          <AppSidebarButton
            :label="page.label"
            :icon="page.icon"
            :to="page.to"
            :expanded="expanded"
            :active="activePageId === page.id"
          />
        </li>
      </ul>
    </div>
  </div>
</template>
