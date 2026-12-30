<script setup lang="ts">
import { onActivated, onDeactivated, ref } from 'vue';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import { usePageActionsHost } from '@/shell/composables/usePageActions';

/**
 * What acts on a superadmin page as a whole, such as the time it covers:
 * beside its title in the header, and above the page where there is no
 * sidebar and the header has no room.
 */
defineSlots<{ default(): unknown }>();

const { headerTarget } = usePageActionsHost();
const hasSidebar = useIsSidebarViewport();

// A page kept alive behind another one must not keep its controls on screen.
const isShown = ref(true);
onActivated(() => {
  isShown.value = true;
});
onDeactivated(() => {
  isShown.value = false;
});
</script>

<template>
  <Teleport v-if="hasSidebar && isShown && headerTarget" :to="headerTarget">
    <div class="flex items-center gap-2"><slot></slot></div>
  </Teleport>
  <div v-else-if="!hasSidebar" class="mb-4 flex flex-wrap items-center gap-2">
    <slot></slot>
  </div>
</template>
