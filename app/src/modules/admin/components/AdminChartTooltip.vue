<script setup lang="ts">
import { computed, ref, useTemplateRef, watch, type CSSProperties } from 'vue';
import { usePreferredReducedMotion } from '@vueuse/core';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type VirtualElement,
} from '@floating-ui/vue';
import type { ViewportPoint } from '@/modules/admin/types';

const props = defineProps<{
  /** Where the tooltip points, read again whenever the page moves. */
  anchor: (() => ViewportPoint) | null;
  /** The chart the anchor lies in, so scrolling past it moves the tooltip along. */
  context: HTMLElement | null;
}>();

const tooltipRef = useTemplateRef('tooltip');

const reference = computed<VirtualElement | null>(() => {
  const { anchor } = props;
  if (!anchor) return null;
  return {
    contextElement: props.context ?? undefined,
    getBoundingClientRect: () => {
      const { x, y } = anchor();
      return {
        x,
        y,
        top: y,
        left: x,
        right: x,
        bottom: y,
        width: 0,
        height: 0,
      };
    },
  };
});

// Positioned in the document rather than the viewport, so scrolling carries
// the tooltip along instead of making it trail behind.
const { floatingStyles, isPositioned } = useFloating(reference, tooltipRef, {
  open: () => props.anchor !== null,
  strategy: 'absolute',
  placement: 'top',
  whileElementsMounted: autoUpdate,
  middleware: [offset(10), flip(), shift({ padding: 8 })],
});

const reducedMotion = usePreferredReducedMotion();
const trailing = ref(false);

// The tooltip glides after the pointer from one point to the next, but appears
// where it belongs: the transition starts only once the first position has
// been painted, two frames on.
watch(isPositioned, (positioned) => {
  trailing.value = false;
  if (!positioned) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      trailing.value = isPositioned.value;
    }),
  );
});

// Inline, so it overrides the fade's classes; it fades as they do.
const tooltipStyles = computed<CSSProperties>(() =>
  trailing.value && reducedMotion.value !== 'reduce'
    ? {
        ...floatingStyles.value,
        transition:
          'opacity 100ms ease-out, transform var(--duration-tooltip-trail) var(--ease-tooltip-trail)',
      }
    : floatingStyles.value,
);
</script>

<!-- The chart announces the same values itself, so the tooltip is hidden from
     assistive technology rather than read twice. -->
<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-100 ease-out motion-reduce:transition-none"
      leave-active-class="transition-opacity duration-100 ease-in motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    >
      <div
        v-if="anchor"
        ref="tooltip"
        class="z-(--z-tooltip) pointer-events-none rounded-lg border border-ghost-border bg-surface px-2.5 py-1.5 text-xs shadow-menu tabular-nums whitespace-nowrap"
        :class="{ invisible: !isPositioned }"
        :style="tooltipStyles"
        aria-hidden="true"
      >
        <slot />
      </div>
    </Transition>
  </Teleport>
</template>
