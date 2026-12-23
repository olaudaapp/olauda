<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';

const { expanded } = storeToRefs(useSidebarStore());
</script>

<!-- Holds AppSidebar's width while its chunk loads, so the page never moves. -->
<template>
  <aside
    aria-hidden="true"
    class="sticky top-0 h-dvh shrink-0 border-r border-ghost-border bg-glass"
    :class="expanded ? 'w-64' : 'w-[61px]'"
  />
</template>
