<script setup lang="ts">
import type { Component } from 'vue';

defineProps<{
  icon: Component;
  label: string;
  /** What it is set to, such as "On". */
  value: string;
  protected: boolean;
}>();
</script>

<!-- How well one part of the account is protected, above what changes it. -->
<template>
  <div class="mx-auto flex items-center gap-2 p-3">
    <component
      :is="icon"
      :size="32"
      class="m-1.5 shrink-0"
      :class="$props.protected ? 'text-success' : 'text-on-ghost-muted'"
    />
    <div class="flex flex-col">
      <span class="type-secondary">{{ label }}</span>
      <span
        class="font-bold"
        :class="$props.protected ? 'text-on-ghost' : 'text-on-ghost-muted'"
        >{{ value }}</span
      >
    </div>
  </div>
</template>
