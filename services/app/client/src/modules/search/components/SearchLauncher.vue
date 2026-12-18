<script setup lang="ts">
import { optionElementId } from '@/modules/search/utils/sections';
import type { SearchItem, SearchSection } from '@/modules/search/types';

defineProps<{
  listboxId: string;
  sections: SearchSection[];
  activeItem?: SearchItem;
}>();

defineEmits<{
  select: [item: SearchItem];
  activate: [item: SearchItem];
}>();
</script>

<template>
  <div class="flex items-start justify-center gap-2 pt-3 pb-6">
    <div
      v-for="section in sections"
      :key="section.title"
      role="group"
      :aria-label="section.title"
      class="launcher-group flex basis-0 items-start"
      :style="{ flexGrow: section.items.length }"
    >
      <div
        v-for="item in section.items"
        :id="optionElementId(listboxId, item)"
        :key="item.id"
        role="option"
        :aria-selected="activeItem === item"
        class="launcher-item flex-1 min-w-max flex flex-col items-center px-1.5 text-center text-on-ghost/80 cursor-pointer select-none"
        @click="$emit('select', item)"
        @pointermove="
          $event.pointerType === 'mouse' &&
          activeItem !== item &&
          $emit('activate', item)
        "
      >
        <span
          class="launcher-icon size-11 rounded-full flex items-center justify-center"
        >
          <component :is="item.icon" :size="22" :stroke-width="1.8" />
        </span>
        <span class="text-[0.8125rem]/5 tracking-tight font-medium">{{
          item.label
        }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.launcher-group + .launcher-group {
  padding-left: 0.5rem;
  position: relative;
}
.launcher-group + .launcher-group::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.75rem;
  height: 2.5rem;
  border-left: 1px solid var(--color-ghost-border);
}
.launcher-icon {
  transition:
    transform 230ms var(--ease-spring),
    background-color 120ms,
    box-shadow 120ms;
}
.launcher-item[aria-selected='true'] {
  color: var(--color-on-ghost);
}
.launcher-item[aria-selected='true'] .launcher-icon {
  transform: translateY(-0.25rem) scale(1.06);
  background: var(--color-glass);
  box-shadow: var(--inset-shadow-rim), var(--shadow-menu);
}
.launcher-item:active .launcher-icon {
  transform: scale(0.95);
}
</style>
