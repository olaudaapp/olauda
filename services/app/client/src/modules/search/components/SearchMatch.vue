<script setup lang="ts">
import { Check, ChevronRight } from '@lucide/vue';
import type { SearchItem } from '@/modules/search/types';

defineProps<{
  item: SearchItem;
  active: boolean;
}>();
</script>

<template>
  <div
    role="option"
    :aria-selected="active"
    class="flex items-center min-h-12 gap-3 px-3 py-1.5 rounded-xl search-match cursor-pointer transition-[scale] duration-100 press:scale-99"
    :class="active ? 'bg-ghost-hover' : ''"
  >
    <span class="shrink-0 flex items-center justify-center size-8">
      <BaseAvatar
        v-if="item.avatar"
        :name="item.avatar.name"
        :picture="item.avatar.picture"
        :size="8"
      />
      <component :is="item.icon" v-else :size="22" :stroke-width="1.8" />
    </span>
    <div class="flex-1 min-w-0">
      <div class="truncate text-base/6 font-medium tracking-tight">
        {{ item.label }}
      </div>
      <div
        v-if="item.description"
        class="text-sm/5 text-on-ghost-muted truncate"
      >
        {{ item.description }}
      </div>
    </div>
    <span
      v-if="item.parent"
      class="max-w-1/3 truncate text-sm text-on-ghost-muted"
      >{{ item.parent }}</span
    >
    <Check v-if="item.checked" :size="18" class="shrink-0" />
    <BaseKbdGroup
      v-else-if="active && item.shortcut"
      :keys="item.shortcut"
      class="shrink-0"
    />
    <ChevronRight
      v-else-if="'opens' in item"
      :size="18"
      class="shrink-0 text-on-ghost-muted"
    />
  </div>
</template>

<style scoped>
/* The highlight itself never fades: scrolling with the arrow keys moves the
   list at once, and a fading highlight would travel along with its old row. */
.search-match > * {
  transition: opacity 140ms ease-out;
}
/* Rows a changed query adds ease in, next to the ones that stay. The best
   match is there at once, or its highlight would blink empty. */
@starting-style {
  .search-match[aria-selected='false'] > * {
    opacity: 0;
  }
}
</style>
