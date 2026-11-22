<script setup lang="ts">
import { useTemplateRef } from 'vue';

defineOptions({ inheritAttrs: false });

defineProps<{
  labelledby?: string;
  /**
   * Lifts the card and its backdrop over a fullscreen overlay that already
   * sits above the normal layers, such as the image viewer. Same layers as
   * BaseSheet's own `elevated`, so a dialog opened from the viewer behaves
   * the same on a phone and on a desktop.
   */
  elevated?: boolean;
  /** Rounder corners for cards without a close button in the corner. */
  round?: boolean;
}>();

defineEmits<{
  cancel: [];
}>();

const dialogEl = useTemplateRef<HTMLElement>('dialogEl');

defineExpose({ dialogEl });
</script>

<template>
  <BaseBackdrop
    blur-size="md"
    opacity="heavy"
    :class="elevated ? 'z-[var(--z-over-viewer-backdrop)]!' : ''"
    @cancel="$emit('cancel')"
  >
    <!-- Focusable, so it can hold focus when it opens with no field of its
         own focused. -->
    <div
      ref="dialogEl"
      v-bind="$attrs"
      tabindex="-1"
      class="bg-canvas rounded-(--card-radius) w-[calc(100%-2rem)] max-h-[min(56rem,calc(100dvh-5rem))] flex flex-col fixed text-left z-(--z-modal) outline-none"
      :class="['max-w-160', elevated ? 'z-[var(--z-over-viewer)]!' : '']"
      :style="{
        '--card-radius': round ? 'var(--radius-3xl)' : 'var(--radius-2xl)',
      }"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="labelledby"
      @click.stop
    >
      <!-- Border drawn above the scroller, which reaches the card's outer
           edge. Under a border of the card's own, the anti-aliased pixels
           along the scroller's clip would let the page show through. -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-30 rounded-(--card-radius) border border-ghost-border"
      />

      <!-- Outside the scroller, so a scrollbar never shifts it. First in the
           DOM to keep it first in tab order. -->
      <div v-if="$slots.corner" class="absolute top-1 right-1 z-20">
        <slot name="corner"></slot>
      </div>

      <!-- Clips its content and the sticky fades (BaseScrollFade) as one, so
           a fade always covers the content right up to the edge. A rounded
           overflow clip on the card would instead clip each composited layer
           on its own: their anti-aliased edge pixels blend, leaving a fringe
           of unblurred content at fractional positions and along the curve.
           The opacity flattens the scroller into one surface that the clip
           path then cuts; just short of 1, so Chromium never takes the
           surface as fully opaque and skips painting what lies under its
           anti-aliased edge. It also makes the scroller the backdrop the fades
           blur, hence the opaque background: over a transparent one the
           blurred copy is translucent, and the sharp content shows through. -->
      <div
        class="min-h-0 p-4 overflow-x-hidden overflow-y-auto overscroll-contain bg-canvas opacity-[.999] [clip-path:inset(0_round_var(--card-radius))]"
      >
        <slot></slot>
      </div>
    </div>
  </BaseBackdrop>
</template>
