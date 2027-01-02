<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
} from 'vue';
import { useWindowSize } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { useOverlayLayer } from '@/common/composables/useOverlayLayer';
import { useViewerDismiss } from '@/common/composables/useViewerDismiss';
import { CloseIcon } from '@/common/icons';
import { lockAxis, VelocityTracker } from '@/common/utils/gesture';
import {
  closePicture,
  flightRect,
  openPicture,
  PICTURE_BACKDROP,
} from '@/common/utils/pictureFlight';
import { clamp } from '@/common/utils/clamp';
import { drawnDim } from '@/common/utils/viewerBackdrop';
import { animateControls } from '@/common/utils/viewerControls';

withDefaults(
  defineProps<{
    name: string;
    picture?: string | null;
    /** Another one fades in, for a picture that changes while it is open. */
    pictureKey?: string;
    /** Whose it is, for people (see BaseAvatar). */
    personId?: string;
    size?: number;
    /** What pressing it does, for screen readers, if more than to show it. */
    label?: string;
  }>(),
  {
    picture: null,
    pictureKey: undefined,
    personId: undefined,
    size: 8,
    label: undefined,
  },
);

const slots = defineSlots<{
  /**
   * Up to two, stacked under the large picture and as wide as it is. Each
   * sits in a `data-viewer-control`.
   */
  actions?(): unknown;
}>();

const { t } = useI18n();

/** The large picture's diameter at most, in px. */
const MAX_DIAMETER = 416;
/** What it leaves free beside it, above and below it, and for the actions. */
const SIDE_ROOM = 24;
const BAR_ROOM = 64;
const ACTIONS_ROOM = 120;
/** The click that ends a drag belongs to it for this long, in ms. */
const CLICK_AFTER_DRAG_MS = 400;

const { width, height } = useWindowSize();
const diameter = computed(() => {
  const actionsRoom = slots.actions ? ACTIONS_ROOM : 0;
  return clamp(
    Math.min(
      width.value - 2 * SIDE_ROOM,
      height.value - 2 * BAR_ROOM - actionsRoom,
    ),
    128,
    MAX_DIAMETER,
  );
});

const isOpen = ref(false);
/** The picture is never in two places: it leaves its own empty meanwhile. */
const isAway = ref(false);

const originEl = useTemplateRef<HTMLElement>('originEl');
const backdrop = useTemplateRef<ComponentPublicInstance>('backdrop');
const backdropEl = () => backdrop.value?.$el as HTMLElement | undefined;

const dismiss = useViewerDismiss({
  viewport: { width, height },
  backdrop: backdropEl,
  spec: PICTURE_BACKDROP,
});
const { stageRef } = dismiss;

function open() {
  isOpen.value = true;
}
function close() {
  isOpen.value = false;
}

useOverlayLayer(isOpen, {
  dismiss: close,
  element: backdropEl,
  trapFocus: true,
});

watch(isOpen, (opened) => {
  document.body.style.overflow = opened ? 'hidden' : '';
});
onBeforeUnmount(() => {
  if (isOpen.value) document.body.style.overflow = '';
});

/** The dim while it still comes in, for a swipe to take over. */
let openingDim: Animation | null = null;

function onEnter(el: Element, done: () => void) {
  const from = flightRect(originEl.value);
  isAway.value = !!from;
  dismiss.reset();
  const { dim, finished } = openPicture(el as HTMLElement, from);
  openingDim = dim;
  void finished.then(() => {
    openingDim = null;
    done();
  });
}

function onLeave(el: Element, done: () => void) {
  openingDim = null;
  const to = isAway.value ? flightRect(originEl.value) : null;
  if (!to) isAway.value = false;
  void closePicture(el as HTMLElement, to).then(() => {
    // Opened again meanwhile, the picture is on its next way.
    if (!isOpen.value) isAway.value = false;
    done();
  });
}

const velocity = new VelocityTracker();
let start: { x: number; y: number } | null = null;
let dragging = false;
let draggedAt = -Infinity;

function onTouchStart(event: TouchEvent) {
  const touch = event.touches[0];
  if (event.touches.length !== 1 || !touch) return;
  dismiss.grab();
  start = { x: touch.clientX, y: touch.clientY };
  dragging = false;
  velocity.reset();
  velocity.record(event.timeStamp, touch.clientY);
}

function startDrag(touch: Touch) {
  dragging = true;
  // From here on, or the picture would jump by how far the finger had to go.
  start = { x: touch.clientX, y: touch.clientY };
  const el = backdropEl();
  if (!el) return;
  if (openingDim) {
    dismiss.setOpenDim(drawnDim(el, PICTURE_BACKDROP));
    openingDim.cancel();
    openingDim = null;
  }
  animateControls(el, 0);
}

function onTouchMove(event: TouchEvent) {
  const touch = event.touches[0];
  if (!start || !touch) return;
  if (!dragging) {
    if (!lockAxis(touch.clientX - start.x, touch.clientY - start.y)) return;
    startDrag(touch);
  }
  if (event.cancelable) event.preventDefault();
  velocity.record(event.timeStamp, touch.clientY);
  dismiss.drag(touch.clientX - start.x, touch.clientY - start.y);
}

function onTouchEnd(event: TouchEvent) {
  if (!start) return;
  start = null;
  if (!dragging) {
    dismiss.returnToRest();
    return;
  }
  dragging = false;
  draggedAt = event.timeStamp;
  if (dismiss.isEnough(velocity.velocity(event.timeStamp))) {
    close();
    return;
  }
  dismiss.returnToRest();
  const el = backdropEl();
  if (el) animateControls(el, 1);
}

function onClick(event: MouseEvent) {
  if (event.timeStamp - draggedAt > CLICK_AFTER_DRAG_MS) close();
}
</script>

<!-- An avatar that grows to a large picture when pressed. -->
<template>
  <button
    ref="originEl"
    type="button"
    class="block shrink-0 rounded-full transition-[scale] duration-200 ease-settle hover:scale-104 active:scale-96"
    :aria-label="label"
    aria-haspopup="dialog"
    :aria-expanded="isOpen"
    @click="open"
  >
    <BaseAvatar
      :class="{ invisible: isAway }"
      :name="name"
      :picture="picture"
      :person-id="personId"
      :size="size"
    />
  </button>

  <Teleport to="body">
    <Transition :css="false" @enter="onEnter" @leave="onLeave">
      <BaseBackdrop
        v-if="isOpen"
        ref="backdrop"
        :blur-size="PICTURE_BACKDROP.blurSize"
        :tint="PICTURE_BACKDROP.tint"
        class="z-viewer! touch-none flex-col outline-none select-none"
        role="dialog"
        aria-modal="true"
        :aria-label="name"
        tabindex="-1"
        @click="onClick"
        @touchstart.passive="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchEnd"
      >
        <div ref="stageRef" data-viewer-stage>
          <div data-viewer-picture class="relative">
            <Transition
              name="fade"
              leave-active-class="absolute inset-0 fade-leave-active"
            >
              <BaseAvatar
                :key="pictureKey"
                :name="name"
                :picture="picture"
                :person-id="personId"
                :size="diameter / 4"
              />
            </Transition>
          </div>
        </div>

        <!-- As high as two, so the picture stays put when one of them goes. -->
        <div
          v-if="$slots.actions"
          class="mt-8 flex min-h-22 w-[calc(100%-3rem)] max-w-104 flex-col gap-2"
          @click.stop
        >
          <slot name="actions"></slot>
        </div>

        <!-- Where the file viewer has it: on a phone the thumb reaches it there. -->
        <div
          class="absolute top-[max(--spacing(4),env(safe-area-inset-top))] max-md:left-[max(--spacing(4),env(safe-area-inset-left))] md:right-[max(--spacing(4),env(safe-area-inset-right))]"
          data-viewer-control
        >
          <BaseButton
            :icon="CloseIcon"
            :aria-label="t('common.actions.close')"
            @click.stop="close"
          />
        </div>
      </BaseBackdrop>
    </Transition>
  </Teleport>
</template>
