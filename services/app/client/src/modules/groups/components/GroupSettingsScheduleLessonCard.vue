<script setup lang="ts">
import { toRef, useTemplateRef } from 'vue';
import { useMenuPosition } from '@/common/composables/useMenuPosition';

/**
 * Floats beside a lesson being edited, over the days next to it. It is part of
 * the page rather than a layer over it: it scrolls along with its lesson, and
 * the rest of the schedule stays in use.
 */
const props = defineProps<{
  lesson: HTMLElement | null;
  /** The schedule, whose width it keeps to. */
  schedule: HTMLElement | null;
  label: string;
}>();

/** The page's gutter, which it may use where the days are narrow. */
const GUTTER_PX = 24;

const card = useTemplateRef('card');

/** As wide as the schedule, between what lies over the page: the header and the actions. */
function freeArea() {
  if (!card.value || !props.schedule) return new DOMRect();
  const { left, width } = props.schedule.getBoundingClientRect();
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(card.value);
  const top = parseFloat(scrollMarginTop);
  const bottom = window.innerHeight - parseFloat(scrollMarginBottom);
  return new DOMRect(
    left - GUTTER_PX,
    top,
    width + 2 * GUTTER_PX,
    bottom - top,
  );
}

const styles = useMenuPosition(toRef(props, 'lesson'), card, {
  placement: 'right-start',
  fallbackPlacements: ['left-start'],
  offset: 8,
  strategy: 'absolute',
  area: freeArea,
  scrollsAlong: true,
});
</script>

<template>
  <section
    ref="card"
    role="dialog"
    :aria-label="label"
    class="absolute z-docked max-h-[calc(100dvh-var(--header-height)-6rem)] w-80 scroll-mt-[calc(var(--header-height)+--spacing(2))] scroll-mb-22 overflow-y-auto rounded-2xl border border-ghost-border bg-canvas p-4 shadow-menu"
    :style="styles"
  >
    <slot />
  </section>
</template>
