<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  /** What the value alone leaves open. */
  detail?: string;
  danger?: boolean;
}>();
</script>

<!-- One of a few numbers a page opens with, in a `<dl>`. -->
<template>
  <div class="flex flex-col gap-1 rounded-xl bg-ghost-hover px-4 py-3">
    <dt class="type-secondary">{{ label }}</dt>
    <dd
      class="text-2xl font-bold tabular-nums"
      :class="{ 'text-danger': danger }"
    >
      {{ value }}
    </dd>
    <dd v-if="detail" class="type-secondary tabular-nums">{{ detail }}</dd>
  </div>
</template>
