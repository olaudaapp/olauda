<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { onClickOutside, useEventListener } from '@vueuse/core';
import AdminChartTooltip from './AdminChartTooltip.vue';
import { steppedIndex } from '@/modules/admin/utils/chartNavigation';
import type { ViewportPoint } from '@/modules/admin/types';

const props = defineProps<{
  /** What the chart shows, for assistive technology. */
  label: string;
  /** How many data points the arrow keys step through. */
  count: number;
  /** Points laid out in rows of this length, e.g. hours of a week; a single row without. */
  columns?: number;
  /** A data point in words, announced as the keyboard steps to it. */
  describe: (index: number) => string;
  /** The point in the viewport a data point's tooltip points at. */
  anchorOf: (index: number) => ViewportPoint;
}>();

defineSlots<{
  default(): unknown;
  tooltip(props: { index: number }): unknown;
}>();

/** The data point pointed at or stepped to; the chart's marks set it on `pointerenter`. */
const active = defineModel<number | null>('active', { required: true });

const { t } = useI18n();
const hintId = useId();
const plotRef = useTemplateRef('plot');
const viaKeyboard = ref(false);

const anchor = computed<(() => ViewportPoint) | null>(() => {
  const index = active.value;
  return index === null ? null : () => props.anchorOf(index);
});

const clear = () => {
  active.value = null;
};

function onKeydown(event: KeyboardEvent) {
  const next = steppedIndex(
    event.key,
    active.value,
    props.count,
    props.columns,
  );
  if (next === undefined) return;
  event.preventDefault();
  viaKeyboard.value = true;
  active.value = next;
}

// Touch captures the pointer to the mark it lands on; released, every mark the
// finger slides over gets its own `pointerenter`, as under a mouse.
function onPointerDown(event: PointerEvent) {
  const target = event.target as Element;
  if (target.hasPointerCapture(event.pointerId)) {
    target.releasePointerCapture(event.pointerId);
  }
}

// A lifted finger leaves the chart too, but its tooltip stays until a tap
// elsewhere.
function onPointerLeave(event: PointerEvent) {
  if (event.pointerType === 'mouse') clear();
}

// Not every browser moves the focus to the chart on a tap, so a tap elsewhere
// cannot be left to `focusout` alone.
onClickOutside(plotRef, clear);

// WCAG 1.4.13: content shown on hover can be dismissed without moving the pointer.
useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape' && active.value !== null) clear();
});

watch(() => props.count, clear);
</script>

<template>
  <div
    ref="plot"
    tabindex="0"
    role="group"
    :aria-label="label"
    :aria-describedby="hintId"
    class="rounded-md outline-none touch-pan-y focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
    @keydown="onKeydown"
    @focusout="clear"
    @pointerdown="onPointerDown"
    @pointerover="viaKeyboard = false"
    @pointerleave="onPointerLeave"
  >
    <slot />

    <p :id="hintId" hidden>{{ t('admin.overview.chart_hint') }}</p>
    <p class="sr-only" aria-live="polite">
      {{ viaKeyboard && active !== null ? describe(active) : '' }}
    </p>

    <AdminChartTooltip :anchor="anchor" :context="plotRef">
      <slot v-if="active !== null" name="tooltip" :index="active" />
    </AdminChartTooltip>
  </div>
</template>
