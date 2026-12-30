<script setup lang="ts">
import { CircleCheck } from '@lucide/vue';
</script>

<!-- Everything was checked and nothing is wrong. -->
<template>
  <p class="flex min-h-7 items-center gap-2 text-on-ghost">
    <CircleCheck :size="20" class="shrink-0 text-success" aria-hidden="true" />
    <slot></slot>
  </p>
</template>
