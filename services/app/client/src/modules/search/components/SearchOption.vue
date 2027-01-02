<script setup lang="ts">
import { CheckIcon, ChevronRightIcon } from '@/common/icons';
import type { SearchItem } from '@/modules/search/types';

defineProps<{
  item: SearchItem;
  active: boolean;
  /** Draws a rule above, inset to where the label starts, like BaseList. */
  separated: boolean;
}>();
</script>

<template>
  <div
    role="option"
    :aria-selected="active"
    class="relative flex items-center gap-3 px-4 py-2.5 transition-hover active:bg-ghost-hover press:bg-ghost-press"
    :class="{
      'before:absolute before:top-0 before:left-15 before:right-4 before:border-t before:border-ghost-border':
        separated,
      'bg-ghost-hover': active,
    }"
  >
    <span
      v-if="item.icon || item.avatar"
      class="shrink-0 flex items-center justify-center size-8 text-on-ghost-muted"
    >
      <BaseAvatar
        v-if="item.avatar"
        :name="item.avatar.name"
        :picture="item.avatar.picture"
        :person-id="item.avatar.personId"
        :size="8"
      />
      <component :is="item.icon" v-else :size="20" />
    </span>

    <span class="flex-1 min-w-0">
      <span class="flex items-center gap-1 text-sm font-medium text-on-ghost">
        <template v-if="item.parent">
          <span class="text-on-ghost-muted truncate">{{ item.parent }}</span>
          <ChevronRightIcon :size="14" class="shrink-0 text-on-ghost-subtle" />
        </template>
        <span class="truncate">{{ item.label }}</span>
      </span>
      <span v-if="item.description" class="block type-caption truncate mt-1">{{
        item.description
      }}</span>
    </span>

    <template v-if="item.kind === 'option'">
      <CheckIcon
        v-if="item.checked"
        :size="16"
        class="shrink-0 text-on-ghost"
      />
    </template>
  </div>
</template>
