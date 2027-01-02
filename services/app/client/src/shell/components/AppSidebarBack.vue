<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import { ChevronLeftIcon } from '@/common/icons';
import { BESIDE_SIDEBAR_OFFSET } from '@/shell/utils/sidebarOffset';

defineProps<{
  label: string;
  to: RouteLocationRaw;
  expanded: boolean;
}>();
</script>

<!-- The way out of an area with a navigation of its own, in the place of the
     group switcher. -->
<template>
  <BaseTooltip
    :content="label"
    placement="right"
    :offset="BESIDE_SIDEBAR_OFFSET"
    :disabled="expanded"
    class="flex w-fit"
  >
    <RouterLink
      :to="to"
      class="sidebar-group flex h-10 items-center overflow-hidden rounded-full text-on-ghost hover-fill"
    >
      <span class="flex w-48 shrink-0 items-center gap-3 pr-4 pl-2.5">
        <ChevronLeftIcon :size="20" class="shrink-0" aria-hidden="true" />
        <span class="sidebar-label min-w-0 truncate text-sm font-medium">{{
          label
        }}</span>
      </span>
    </RouterLink>
  </BaseTooltip>
</template>
