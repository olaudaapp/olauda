<script setup lang="ts">
import GroupHolidaySource from '@/modules/groups/components/GroupHolidaySource.vue';

defineProps<{
  /** A column, or on a phone the whole width, times included. */
  gridColumn: string;
  name: string;
  /** The holiday's kind, or how long until it begins or school starts. */
  detail: string;
}>();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-1 px-4 py-12 text-center [grid-row:2/-1]"
    :style="{ gridColumn }"
  >
    <span class="text-2xl font-bold text-balance text-on-ghost">
      {{ name }}
    </span>
    <span class="text-sm text-on-ghost-muted">{{ detail }}</span>
    <GroupHolidaySource class="mt-6 max-w-80 text-balance" />
  </div>
</template>
