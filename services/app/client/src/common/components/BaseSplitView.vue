<script setup lang="ts">
defineProps<{
  /** A change starts the new detail at the top without moving the list. */
  detailKey?: string;
}>();
</script>

<template>
  <div class="mx-auto flex w-full max-w-325 flex-1">
    <!-- The list keeps the window scroll used by the schedule's day and month views. -->
    <div class="flex min-w-0 flex-1 flex-col overflow-x-clip">
      <slot />
    </div>
    <div
      v-if="detailKey"
      :key="detailKey"
      class="sticky top-(--header-height) flex h-[calc(100dvh-var(--header-height)-var(--tab-bar-height))] w-1/2 min-w-0 flex-none flex-col self-start overflow-x-hidden overflow-y-auto overscroll-contain border-l border-ghost-border xl:px-3"
    >
      <slot name="detail" />
    </div>
  </div>
</template>
