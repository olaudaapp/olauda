<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<!-- One value under what it is, in a `<dl>` that lays several out. -->
<template>
  <div class="min-w-0">
    <dt class="type-secondary">{{ label }}</dt>
    <dd class="font-medium text-on-ghost tabular-nums"><slot></slot></dd>
  </div>
</template>
