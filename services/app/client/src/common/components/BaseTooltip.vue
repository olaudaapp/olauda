<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { useMenuPosition } from '@/common/composables/useMenuPosition';
import { shortcutText } from '@/common/utils/shortcutLabel';
import {
  claimActiveTooltip,
  coolDownTooltips,
  LINGER_MS,
  releaseActiveTooltip,
  tooltipOpenDelay,
} from '@/common/utils/tooltipGroup';

const props = withDefaults(
  defineProps<{
    content?: string;
    shortcut?: string[];
    disabled?: boolean;
    placement?: 'top' | 'bottom' | 'left' | 'right';
    /** Distance in px between the trigger and the tooltip. */
    offset?: number;
  }>(),
  {
    placement: 'right',
    offset: 8,
  },
);

const triggerRef = ref<HTMLElement | null>(null);
const tooltipRef = ref<HTMLElement | null>(null);
const tooltipStyles = useMenuPosition(triggerRef, tooltipRef, {
  placement: () => props.placement,
  offset: () => props.offset,
});

const isOpen = ref(false);
/** One tooltip takes over from another: they trade places without a motion. */
const isSwap = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function giveWay() {
  clearTimeout(timer);
  isSwap.value = true;
  isOpen.value = false;
}

function open() {
  clearTimeout(timer);
  if (props.disabled || !props.content) return;
  isSwap.value = claimActiveTooltip(giveWay);
  isOpen.value = true;
}

function close() {
  clearTimeout(timer);
  if (!isOpen.value) return;
  isSwap.value = false;
  isOpen.value = false;
  releaseActiveTooltip(giveWay);
}

function closeSoon() {
  clearTimeout(timer);
  timer = setTimeout(close, LINGER_MS);
}

function dismiss() {
  close();
  coolDownTooltips();
}

// A finger never hovers; browsers only pretend it does once it lets go.
function onPointerEnter(event: PointerEvent) {
  if (event.pointerType === 'touch') return;
  clearTimeout(timer);
  timer = setTimeout(open, tooltipOpenDelay());
}

// Not on every focus: a press focuses its control too, and a closing menu
// hands focus back to its own.
function onFocusIn(event: FocusEvent) {
  if ((event.target as Element).matches(':focus-visible')) open();
}

// Only a tooltip on screen listens, so a page full of closed ones costs
// nothing on every key.
useEventListener(
  () => (isOpen.value ? document : null),
  'keydown',
  (event: KeyboardEvent) => {
    if (event.key === 'Escape') dismiss();
  },
);

watch(
  () => props.disabled || !props.content,
  (isOff) => {
    if (isOff) close();
  },
);
onBeforeUnmount(close);
</script>

<template>
  <div
    ref="triggerRef"
    class="inline-block"
    @pointerenter="onPointerEnter"
    @pointerleave="closeSoon"
    @pointerdown="dismiss"
    @focusin="onFocusIn"
    @focusout="closeSoon"
    @click="dismiss"
  >
    <slot></slot>

    <!-- The corners make a capsule of one line and stay the same on more. -->
    <Teleport to="body">
      <Transition name="fade-dropdown" :css="!isSwap">
        <div
          v-if="isOpen"
          ref="tooltipRef"
          role="tooltip"
          class="pointer-events-none z-(--z-tooltip) w-max max-w-80 rounded-[14px] border border-ghost-border bg-surface px-2.75 py-1.25 text-xs/4 font-medium break-words shadow-menu"
          :style="tooltipStyles"
        >
          {{ content }}
          <span
            v-if="shortcut"
            class="ml-1.5 font-normal whitespace-nowrap text-on-ghost-muted"
            >{{ shortcutText(shortcut) }}</span
          >
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
