<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutationObserver, useResizeObserver } from '@vueuse/core';
import type { NowMarker } from '@/modules/schedule/utils/nowMarker';
import { nowLineMask, type Span } from '@/modules/schedule/utils/nowLine';

/** Closer above or below text than this, the line would look like it underlined it. */
const CLEARANCE_PX = 4;

const props = defineProps<{
  marker: NowMarker | null;
  /** Draws a line across the day, as through a lesson; a divider is one itself. */
  hasLine?: boolean;
  /** Moves along on the line, telling how long free time still lasts. */
  label?: string;
}>();

const emit = defineEmits<{
  (e: 'toggle-time'): void;
}>();

const { t } = useI18n();

const root = useTemplateRef<HTMLElement>('root');
const labelEl = useTemplateRef<HTMLElement>('labelEl');

/** How far down the day's grid now is as last measured, and what its line leaves out. */
const placement = ref<{ y: number; mask?: string } | null>(null);

/**
 * Only time moves the marker along; when its row resizes, it keeps its place
 * in the row instead of sliding after it.
 */
const glides = ref(false);

/** What the line runs into at `y`, as spans of the column's width. */
function contentAt(y: number, grid: HTMLElement, column: DOMRect): Span[] {
  if (labelEl.value) {
    const half = labelEl.value.offsetWidth / 2;
    return [[column.width / 2 - half, column.width / 2 + half]];
  }
  return [...grid.querySelectorAll('[data-now-clear]')].flatMap((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const isHit =
      top - column.top - CLEARANCE_PX <= y &&
      y <= bottom - column.top + CLEARANCE_PX;
    return isHit ? [[left - column.left, right - column.left] as const] : [];
  });
}

// Rows size to their content, so the grid reports where each one ended up.
function place() {
  const grid = root.value?.parentElement;
  const { marker } = props;
  if (!root.value || !grid || !marker) return;
  const { gridTemplateRows, rowGap } = getComputedStyle(grid);
  const heights = gridTemplateRows.split(' ').map(parseFloat);
  const gap = parseFloat(rowGap) || 0;
  const extentOf = (from: number, to: number) =>
    heights
      .slice(from - 1, to - 1)
      .reduce((sum, height) => sum + height + gap, 0);
  const top = extentOf(1, marker.firstRow);
  const height = extentOf(marker.firstRow, marker.lastRow + 1) - gap;

  /*
   * Keeps clear of the card's rounded corners, so the marker always rests on
   * its straight edge; a row too short for both corners holds it in the middle.
   */
  const corner = parseFloat(getComputedStyle(root.value).borderTopLeftRadius);
  const y =
    top +
    Math.min(corner, height / 2) +
    Math.max(0, height - 2 * corner) * marker.progress;
  const column = root.value.getBoundingClientRect();
  placement.value = {
    y,
    mask: props.hasLine
      ? nowLineMask(column.width, contentAt(y, grid, column))
      : undefined,
  };
}
watch(
  [() => props.marker, () => props.hasLine, () => props.label],
  ([marker], [previous]) => {
    glides.value = !!marker && !!previous && placement.value !== null;
    place();
  },
  { immediate: true, flush: 'post' },
);

useResizeObserver(
  () => root.value?.parentElement,
  () => {
    glides.value = false;
    place();
  },
);

// Notes and changes that load later put more in the line's way.
useMutationObserver(() => root.value?.parentElement, place, {
  childList: true,
  subtree: true,
});

const transform = computed(
  () => placement.value && `translateY(${placement.value.y}px)`,
);
</script>

<!-- Fills the lesson column, whose left edge, where the cards begin, it starts on. -->
<template>
  <div
    v-if="marker"
    ref="root"
    class="pointer-events-none z-[3] col-start-2 row-span-full rounded-xl"
  >
    <div
      class="relative"
      :class="{
        'transition-transform duration-700 ease-(--ease-settle)': glides,
        invisible: !transform,
      }"
      :style="{ transform: transform ?? undefined }"
    >
      <div
        v-if="hasLine"
        class="absolute inset-x-0 h-0.5 -translate-y-1/2 bg-accent"
        :style="{ maskImage: placement?.mask }"
        aria-hidden="true"
      />
      <div
        class="absolute size-2.5 -translate-1/2 rounded-full bg-accent"
        aria-hidden="true"
      />
      <button
        v-if="label"
        ref="labelEl"
        type="button"
        :aria-label="`${label}, ${t('schedule.actions.toggle_time_display')}`"
        class="pointer-events-auto absolute left-1/2 -translate-1/2 cursor-pointer rounded-md text-xs font-medium whitespace-nowrap text-accent tabular-nums touch-target after:min-h-11 after:min-w-11"
        @click="emit('toggle-time')"
      >
        {{ label }}
      </button>
    </div>
  </div>
</template>
