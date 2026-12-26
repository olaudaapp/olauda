<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useEventListener } from '@vueuse/core';
import { useToast } from '@/common/composables/useToast';
import { useToastSwipe } from '@/common/composables/useToastSwipe';
import {
  TOAST_TRANSITION_MS,
  placeToasts,
  stackHeight,
  type ToastHeights,
} from '@/common/utils/toastStack';

const { toasts, dismiss, setIsHovered } = useToast();
const { t } = useI18n();

/** Until a toast has measured itself, which it does before its first paint. */
const UNMEASURED: ToastHeights = { collapsed: 0, expanded: 0 };

const isExpanded = ref(false);
const stack = useTemplateRef('stack');
const measuredHeights = reactive(new Map<number, ToastHeights>());

const heights = computed(() =>
  toasts.map((toast) => measuredHeights.get(toast.id) ?? UNMEASURED),
);
const placements = computed(() => placeToasts(heights.value, isExpanded.value));
const placedToasts = computed(() =>
  toasts.flatMap((toast, index) => {
    const placement = placements.value[index];
    return placement ? [{ toast, placement }] : [];
  }),
);

// Reaches across the gaps between the toasts, so a pointer on its way from
// one to the next never leaves the stack.
const hoverAreaHeight = computed(() =>
  stackHeight(heights.value, placements.value, isExpanded.value),
);

watch(
  () => toasts.map((toast) => toast.id),
  (ids) => {
    const shown = new Set(ids);
    for (const id of measuredHeights.keys()) {
      if (!shown.has(id)) measuredHeights.delete(id);
    }
    if (ids.length === 0) isExpanded.value = false;
  },
);

// A toast on its way out may still report, and must not be listed again.
function recordHeights(id: number, measured: ToastHeights) {
  const isListed = toasts.some((toast) => toast.id === id);
  if (isListed) measuredHeights.set(id, measured);
}

const { isDragging } = useToastSwipe(stack, {
  toastAt(target) {
    if (!(target instanceof Element)) return null;
    const toastEl = target.closest<HTMLElement>('[data-toast-id]');
    const card = toastEl?.querySelector<HTMLElement>('[data-toast-card]');
    if (!toastEl || !card) return null;

    const id = Number(toastEl.dataset.toastId);
    // A progress toast stays until its work is done, and one already on its
    // way out is no longer listed.
    const isDismissible = toasts.some(
      (toast) => toast.id === id && !toast.progress,
    );
    return isDismissible ? { id, el: card } : null;
  },
  onSwipedAway: dismiss,
});

// A toast must not time out while its message is being read, nor from under
// the finger dragging it.
watch([isExpanded, isDragging], ([expanded, dragging]) =>
  setIsHovered(expanded || dragging),
);
onBeforeUnmount(() => setIsHovered(false));

function expand() {
  isExpanded.value = true;
}

function collapse() {
  isExpanded.value = false;
}

// Touch has no hover, and the mouse events a browser emulates after a tap
// would expand the stack on a tap meant for the close button. A tap on a toast
// expands it instead, and a press anywhere else collapses it.
function onPointerEnter(e: PointerEvent) {
  if (e.pointerType !== 'touch') expand();
}

function onPointerLeave(e: PointerEvent) {
  if (e.pointerType !== 'touch') collapse();
}

function onStackClick(e: MouseEvent) {
  if (e.target instanceof Element && e.target.closest('button')) return;
  expand();
}

// Covered toasts are inert, so the keyboard reaches the others only through
// the one in front. A press focuses its button too, which is no reason to
// expand, nor to collapse once that focus goes; only focus the keyboard moved
// there is.
let hasKeyboardFocus = false;

function onFocusIn(e: FocusEvent) {
  if (!(e.target instanceof Element && e.target.matches(':focus-visible'))) {
    return;
  }
  hasKeyboardFocus = true;
  expand();
}

function onFocusOut(e: FocusEvent) {
  const next = e.relatedTarget;
  if (next instanceof Node && stack.value?.contains(next)) return;
  if (!hasKeyboardFocus) return;
  hasKeyboardFocus = false;
  if (!stack.value?.matches(':hover')) collapse();
}

useEventListener(
  () => (isExpanded.value ? document : null),
  'pointerdown',
  (e: PointerEvent) => {
    if (e.target instanceof Node && stack.value?.contains(e.target)) return;
    collapse();
  },
  { capture: true, passive: true },
);
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed top-[max(--spacing(6),env(safe-area-inset-top))] right-[max(--spacing(6),env(safe-area-inset-right))] z-(--z-toast) max-w-[min(400px,calc(100vw-40px))] w-full pointer-events-none max-sm:top-[calc(--spacing(4)+env(safe-area-inset-top))] max-sm:right-0 max-sm:left-0 max-sm:max-w-[calc(100vw-32px)] max-sm:mx-auto"
      role="region"
      data-beside-dialogs
      :aria-label="t('common.notifications')"
      aria-live="polite"
      :style="{ '--toast-duration': `${TOAST_TRANSITION_MS}ms` }"
    >
      <div
        ref="stack"
        class="relative w-full"
        @pointerenter="onPointerEnter"
        @pointerleave="onPointerLeave"
        @click="onStackClick"
        @focusin="onFocusIn"
        @focusout="onFocusOut"
      >
        <div
          class="absolute top-0 left-0 w-full"
          :class="{ 'pointer-events-auto': toasts.length > 0 }"
          :style="{ height: `${hoverAreaHeight}px` }"
        ></div>

        <!-- The duration is given rather than read off the toast, whose own
             transition may have nothing to do as it leaves. -->
        <TransitionGroup
          tag="div"
          appear
          class="relative w-full"
          :duration="TOAST_TRANSITION_MS"
          enter-from-class="is-entering"
          leave-active-class="is-leaving"
          move-class="is-moved"
        >
          <BaseToastItem
            v-for="{ toast, placement } in placedToasts"
            :key="toast.id"
            :toast="toast"
            :placement="placement"
            :expanded="isExpanded"
            @measure="recordHeights(toast.id, $event)"
            @dismiss="dismiss(toast.id)"
          />
        </TransitionGroup>
      </div>
    </div>
  </Teleport>
</template>
