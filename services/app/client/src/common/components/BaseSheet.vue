<script setup lang="ts">
import type { ComponentRootRef } from '@/common/types';
import { onBeforeUnmount, ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import {
  DISMISS_BACKDROP_FADE,
  lockAxis,
  PULL_AGAINST_RESISTANCE,
  SNAP_BACK_MS,
  TOUCH_SLOP,
  VelocityTracker,
} from '@/common/utils/gesture';
import { SETTLE_EASING } from '@/common/utils/motion';
import {
  applyBackdropDim,
  backdropTransition,
  clearBackdropDim,
  type BackdropSpec,
} from '@/common/utils/backdrop';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { expandFrom, type MorphOrigin } from '@/common/utils/morph';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    open?: boolean;
    /**
     * Lifts the sheet and its backdrop over a fullscreen overlay that already
     * sits above the normal layers, such as the image viewer. Without it the
     * sheet opens underneath that overlay, and its backdrop never gets the
     * taps that dismiss it.
     */
    elevated?: boolean;
    /** Menu sheets stack above modal sheets so selects inside modals work. */
    layer?: 'modal' | 'menu';
    /** Grows the sheet out of this on open, instead of sliding it up. */
    origin?: MorphOrigin | null;
    /**
     * Reaches up to the status bar, whatever it holds. It has no handle: what
     * it holds at the top drags it instead, marked with `data-drag-handle`.
     */
    tall?: boolean;
    /**
     * Cancelling asks first, so dragging the sheet down leaves it in place
     * instead of moving it away before the answer.
     */
    asksBeforeCancel?: boolean;
  }>(),
  {
    open: true,
    layer: 'modal',
    origin: null,
  },
);

const emit = defineEmits<{
  (e: 'cancel'): void;
}>();

const sheetEl = ref<HTMLElement | null>(null);
const scrollEl = ref<HTMLElement | null>(null);
const backdropComponent = ref<ComponentRootRef | null>(null);

let dragStartX = 0;
let dragStartY = 0;
let currentDragY = 0;
let isDragging = false;
let isHorizontalDrag = false;
const dragVelocity = new VelocityTracker();
let dragHandled = false;
let isDragFromHandle = false;

const isDraggingDismiss = ref(false);

const DISMISS_THRESHOLD = 100;
/** Firmer than the image viewer's: a sheet holds a form that is easy to lose. */
const VELOCITY_THRESHOLD = 0.5;
const SHEET_BACKDROP: BackdropSpec = { blurSize: 'sm', tint: 'depth' };

function getBackdropEl(): HTMLElement | null {
  return backdropComponent.value?.$el || null;
}

// Follows the backdrop as it comes and goes, and lets go of it on unmount.
useEventListener(getBackdropEl, 'touchstart', onTouchStart, { passive: true });
useEventListener(getBackdropEl, 'touchmove', onTouchMove, { passive: false });
useEventListener(getBackdropEl, ['touchend', 'touchcancel'], onTouchEnd);

// The sheet settles after a drag; an unmount in the meantime cancels it.
const settleTimers = new Set<ReturnType<typeof setTimeout>>();
function afterSettling(ms: number, settle: () => void) {
  const timer = setTimeout(() => {
    settleTimers.delete(timer);
    settle();
  }, ms);
  settleTimers.add(timer);
}
onBeforeUnmount(() => settleTimers.forEach(clearTimeout));

function onTouchStart(e: TouchEvent) {
  if (!sheetEl.value) return;

  const target = e.target as HTMLElement;
  isDragFromHandle = !!target.closest('[data-drag-handle]');
  const isInsideSheet = sheetEl.value.contains(target);

  const scroller = target.closest('.overflow-y-auto');
  const scrollTop = scroller
    ? scroller.scrollTop
    : (scrollEl.value?.scrollTop ?? 0);
  if (isInsideSheet && !isDragFromHandle && scrollTop > 0) return;

  dragHandled = false;
  isDraggingDismiss.value = false;
  const touch = e.touches[0];
  if (!touch) return;
  dragStartX = touch.clientX;
  dragStartY = touch.clientY;
  dragVelocity.reset();
  dragVelocity.record(e.timeStamp, 0);
  currentDragY = 0;
  isDragging = true;
  isHorizontalDrag = false;
  prepareHaptic('thresholdActivate');
}

function onTouchMove(e: TouchEvent) {
  if (!isDragging || !sheetEl.value) return;
  const touch = e.touches[0];
  if (!touch) return;

  const deltaX = touch.clientX - dragStartX;
  const deltaY = touch.clientY - dragStartY;

  if (currentDragY === 0 && lockAxis(deltaX, deltaY) === 'x') {
    isHorizontalDrag = true;
    isDragging = false;
    return;
  }

  if (isHorizontalDrag) return;

  // Up scrolls what the sheet holds, unless the finger already drags the sheet.
  if (deltaY < 0 && !isDragFromHandle && currentDragY === 0) {
    isDragging = false;
    return;
  }

  if (deltaY < 0) {
    // A tall sheet has no room to be pulled up into.
    const pulled = props.tall ? 0 : deltaY * PULL_AGAINST_RESISTANCE;
    sheetEl.value.style.transform = `translateY(${pulled}px)`;
    sheetEl.value.style.transition = 'none';
    return;
  }

  if (deltaY > 0 && e.cancelable) e.preventDefault();

  const wasPastThreshold = currentDragY > DISMISS_THRESHOLD;
  currentDragY = deltaY;
  const isPastThreshold = currentDragY > DISMISS_THRESHOLD;
  if (wasPastThreshold !== isPastThreshold) {
    haptic(isPastThreshold ? 'thresholdActivate' : 'thresholdDeactivate');
  }
  dragVelocity.record(e.timeStamp, deltaY);
  sheetEl.value.style.transform = `translateY(${deltaY}px)`;
  sheetEl.value.style.transition = 'none';

  const backdropEl = getBackdropEl();
  if (backdropEl && deltaY > 0) {
    const progress = Math.min(deltaY / DISMISS_THRESHOLD, 1);
    applyBackdropDim(
      backdropEl,
      1 - progress * DISMISS_BACKDROP_FADE,
      SHEET_BACKDROP,
    );
  }
}

function clearSheetDrag() {
  if (!sheetEl.value) return;
  sheetEl.value.style.transform = '';
  sheetEl.value.style.transition = '';
}

function onTouchEnd() {
  if (!isDragging || !sheetEl.value) return;
  isDragging = false;

  if (Math.abs(currentDragY) >= TOUCH_SLOP) dragHandled = true;

  const velocity = dragVelocity.velocity(performance.now());
  const shouldDismiss =
    currentDragY > DISMISS_THRESHOLD ||
    (velocity > VELOCITY_THRESHOLD && currentDragY > 20);

  if (shouldDismiss && !props.asksBeforeCancel) {
    isDraggingDismiss.value = true;
    sheetEl.value.style.transition =
      'transform 150ms cubic-bezier(0.32,0,0.67,1)';
    sheetEl.value.style.transform = 'translateY(100%)';

    const backdropEl = getBackdropEl();
    if (backdropEl) {
      applyBackdropDim(backdropEl, 0, SHEET_BACKDROP, backdropTransition(150));
    }

    afterSettling(150, () => {
      emit('cancel');
      afterSettling(300, () => {
        isDraggingDismiss.value = false;
        clearSheetDrag();
        if (backdropEl) clearBackdropDim(backdropEl);
        dragHandled = false;
      });
    });
  } else {
    sheetEl.value.style.transition = `transform ${SNAP_BACK_MS}ms ${SETTLE_EASING}`;
    sheetEl.value.style.transform = 'translateY(0)';

    const backdropEl = getBackdropEl();
    const snappedBackdrop = currentDragY > 0;
    if (backdropEl && snappedBackdrop) {
      applyBackdropDim(
        backdropEl,
        1,
        SHEET_BACKDROP,
        backdropTransition(SNAP_BACK_MS),
      );
    }

    afterSettling(220, () => {
      dragHandled = false;
      clearSheetDrag();
      if (backdropEl && snappedBackdrop) clearBackdropDim(backdropEl);
    });
    if (shouldDismiss) emit('cancel');
  }
}

function onSheetEnter(el: Element) {
  if (props.origin) expandFrom(el as HTMLElement, props.origin);
}

function onBackdropBeforeLeave(el: Element) {
  if (!isDraggingDismiss.value) clearBackdropDim(el as HTMLElement);
}

function onBackdropClick() {
  if (dragHandled) {
    dragHandled = false;
    return;
  }
  emit('cancel');
}

defineExpose({ sheetEl });
</script>

<template>
  <Teleport to="body">
    <Transition
      appear
      enter-from-class="backdrop-fade-enter-from"
      enter-active-class="backdrop-fade-enter-active"
      :leave-active-class="
        isDraggingDismiss ? '' : 'backdrop-fade-leave-active'
      "
      :leave-to-class="isDraggingDismiss ? '' : 'backdrop-fade-leave-to'"
      @before-leave="onBackdropBeforeLeave"
    >
      <BaseBackdrop
        v-if="open"
        ref="backdropComponent"
        blur-size="sm"
        :class="
          elevated
            ? 'z-over-viewer-backdrop!'
            : layer === 'menu'
              ? 'z-menu-overlay!'
              : ''
        "
        @cancel="onBackdropClick"
      />
    </Transition>

    <Transition
      appear
      :enter-active-class="origin ? '' : 'animate-sheet-up'"
      :leave-active-class="isDraggingDismiss ? '' : 'animate-sheet-down'"
      @enter="onSheetEnter"
    >
      <!-- No overflow clipping here: Chromium drops the masks of backdrop
           filters (BaseScrollFade) under a rounded overflow clip, leaving a
           hard edge. The scroller rounds its own clip instead. The surface
           goes on below the screen, for pulling the sheet up to reveal. -->
      <div
        v-if="open"
        ref="sheetEl"
        tabindex="-1"
        v-bind="$attrs"
        class="fixed bottom-0 left-0 right-0 flex flex-col rounded-t-(--sheet-radius) shadow-menu outline-none after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-25"
        :class="[
          elevated ? 'z-over-viewer' : layer === 'menu' ? 'z-menu' : 'z-modal',
          // The tall sheet's corners share their centre with the round buttons
          // in them: 20px, and 16px further out 36px.
          tall
            ? 'h-[calc(100dvh-env(safe-area-inset-top))] bg-canvas [--sheet-radius:var(--radius-3xl)] after:bg-canvas'
            : 'max-h-[85dvh] bg-surface [--sheet-radius:var(--radius-2xl)] after:bg-surface',
        ]"
        @click.stop
        @touchstart="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchEnd"
      >
        <!-- Top border drawn above the content: sticky fades reach up to the
             sheet's edge and would otherwise paint over the border where it
             curves around the rounded corners. -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 z-30 rounded-t-(--sheet-radius) border-t border-ghost-border"
        />

        <!-- Overlays the scroller's top padding, so it always stays in place
             while sticky headers can still fade out underneath it. -->
        <div
          v-if="!tall"
          class="absolute top-0 inset-x-0 z-20 flex justify-center pt-2 pb-3 cursor-grab active:cursor-grabbing touch-none select-none"
          data-drag-handle
        >
          <div
            class="w-16 h-1 rounded-full bg-on-ghost-subtle opacity-50 pointer-events-none"
          />
        </div>

        <!-- Clips like BaseModalCard's scroller, see there; the clip path
             rounds the top corners like the sheet's. -->
        <div
          ref="scrollEl"
          class="min-h-0 pb-[max(--spacing(4),env(safe-area-inset-bottom))] overflow-x-hidden overflow-y-auto overscroll-contain opacity-[.999] [clip-path:inset(0_round_var(--sheet-radius)_var(--sheet-radius)_0_0)]"
          :class="tall ? 'flex-1 bg-canvas' : 'bg-surface pt-6'"
        >
          <slot></slot>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
