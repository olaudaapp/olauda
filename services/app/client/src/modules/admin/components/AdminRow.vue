<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ChevronRightIcon } from '@/common/icons';

defineProps<{
  /** The page the whole row opens, apart from what stands at its end. */
  to?: RouteLocationRaw;
}>();

defineSlots<{
  icon?(): unknown;
  /** What it is. */
  default(): unknown;
  /** What is known about it, in words, as a phone shows no column headings. */
  summary?(): unknown;
  /** A figure, or what can be done about it. */
  end?(): unknown;
}>();
</script>

<!-- An item of a list on a phone, with the measures of a BaseList. -->
<template>
  <div
    class="relative flex min-h-14 items-center gap-x-3 gap-y-2 px-4 py-2.5 md:px-3"
    :class="{ 'hover-fill md:rounded-xl': to, 'flex-wrap': $slots.end }"
  >
    <slot name="icon"></slot>
    <!-- With a large system font, what stands at the end goes below. -->
    <div
      class="flex min-w-0 flex-1 flex-col gap-0.5"
      :class="{ 'basis-40': $slots.end }"
    >
      <component
        :is="to ? RouterLink : 'div'"
        :to="to"
        class="type-item wrap-anywhere"
        :class="{ 'after:absolute after:inset-0': to }"
        ><slot></slot
      ></component>
      <div
        v-if="$slots.summary"
        class="text-sm/5 wrap-anywhere text-on-ghost-muted"
      >
        <slot name="summary"></slot>
      </div>
    </div>
    <div v-if="$slots.end" class="relative shrink-0">
      <slot name="end"></slot>
    </div>
    <ChevronRightIcon
      v-else-if="to"
      :size="20"
      class="shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </div>
</template>
