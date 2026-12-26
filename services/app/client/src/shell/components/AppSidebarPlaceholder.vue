<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';

const { expanded } = storeToRefs(useSidebarStore());
</script>

<!-- Holds AppSidebar's place while its chunk loads, so the page never moves. -->
<template>
  <aside
    aria-hidden="true"
    class="sidebar-column sticky top-0 h-dvh shrink-0 p-2 pt-[max(--spacing(2),env(safe-area-inset-top))] pr-0"
    :style="{ '--sidebar-open': expanded ? 1 : 0 }"
  >
    <div class="sidebar-panel h-full"></div>
  </aside>
</template>
