<script setup lang="ts">
import { CheckIcon, ChevronRightIcon } from '@/common/icons';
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
    class="flex items-center min-h-12 gap-3 px-3 py-1.5 rounded-xl search-match press:bg-ghost-press"
    :class="active ? 'bg-ghost-hover' : ''"
  >
    <span class="shrink-0 flex items-center justify-center size-8">
      <BaseAvatar
        v-if="item.avatar"
        :name="item.avatar.name"
        :picture="item.avatar.picture"
        :person-id="item.avatar.personId"
        :size="8"
      />
      <component :is="item.icon" v-else :size="22" />
    </span>
    <div class="flex-1 min-w-0">
      <div class="truncate font-medium">
        {{ item.label }}
      </div>
      <div v-if="item.description" class="type-secondary truncate">
        {{ item.description }}
      </div>
    </div>
    <span v-if="item.parent" class="max-w-1/3 truncate type-secondary">{{
      item.parent
    }}</span>
    <CheckIcon v-if="item.checked" :size="18" class="shrink-0" />
    <BaseKbdGroup
      v-else-if="active && item.shortcut"
      :keys="item.shortcut"
      class="shrink-0"
    />
    <ChevronRightIcon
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
