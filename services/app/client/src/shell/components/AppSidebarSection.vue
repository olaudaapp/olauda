<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { ChevronDown } from '@lucide/vue';
import AppSidebarList, { type SidebarEntry } from './AppSidebarList.vue';
import AppSidebarRow from './AppSidebarRow.vue';

const props = defineProps<{
  label: string;
  entries: SidebarEntry[];
  activeId: string | null;
  /** Another list holds the selection. */
  selectionElsewhere: boolean;
  /** Names its rows beside them, for the icon rail. */
  tooltips: boolean;
}>();

const listId = useId();
const hasActivePage = computed(() => props.activeId !== null);
const open = ref(hasActivePage.value);

watch(hasActivePage, (active) => {
  if (active) open.value = true;
});
</script>

<template>
  <div class="flex shrink-0 flex-col">
    <AppSidebarRow
      :label="label"
      :icon="ChevronDown"
      :tooltip="tooltips"
      muted
      :aria-expanded="open"
      :aria-controls="listId"
      @click="open = !open"
    >
      <template #icon>
        <ChevronDown
          :size="18"
          aria-hidden="true"
          class="transition-[rotate] duration-300 ease-(--ease-settle)"
          :class="{ '-rotate-90': !open }"
        />
      </template>
    </AppSidebarRow>

    <!-- Rows of 0fr to 1fr animate the list's height without measuring it. -->
    <div
      :id="listId"
      class="sidebar-section-list grid"
      :data-open="open || undefined"
      :inert="!open"
    >
      <AppSidebarList
        role="group"
        :aria-label="label"
        class="min-h-0 overflow-hidden"
        :entries="entries"
        :active-id="activeId"
        :selection-elsewhere="selectionElsewhere"
        :tooltips="tooltips"
      />
    </div>
  </div>
</template>

<style scoped>
/* Fades and blurs as the site's menus do (`dissolve` in style.css). */
.sidebar-section-list {
  grid-template-rows: 0fr;
  opacity: 0;
  filter: blur(5px);
  transition:
    grid-template-rows 350ms var(--ease-settle),
    opacity 150ms linear,
    filter 150ms cubic-bezier(0.25, 0, 0.3, 1);
}
.sidebar-section-list[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
  filter: none;
  transition:
    grid-template-rows 350ms var(--ease-settle),
    opacity 250ms linear,
    filter 250ms cubic-bezier(0.25, 0.5, 0.75, 1);
}
</style>
