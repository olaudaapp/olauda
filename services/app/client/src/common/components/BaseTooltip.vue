<script setup lang="ts">
import { ref, onBeforeUnmount, computed, type CSSProperties } from 'vue';
import { useEventListener } from '@vueuse/core';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue';
import {
  claimActiveTooltip,
  coolDownTooltips,
  releaseActiveTooltip,
  tooltipOpenDelay,
} from '@/common/utils/tooltipGroup';

type Side = 'top' | 'bottom' | 'left' | 'right';

const props = withDefaults(
  defineProps<{
    content?: string;
    shortcut?: string[];
    disabled?: boolean;
    placement?: Side;
  }>(),
  {
    placement: 'right',
  },
);

const isVisible = ref(false);
const openedWarm = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const tooltipRef = ref<HTMLElement | null>(null);

const { floatingStyles, isPositioned, placement } = useFloating(
  triggerRef,
  tooltipRef,
  {
    strategy: 'fixed',
    placement: () => props.placement,
    whileElementsMounted: autoUpdate,
    transform: false,
    middleware: [offset(8), flip(), shift({ padding: 8 })],
  },
);
const tooltipStyle = computed<CSSProperties>(() => ({
  ...floatingStyles.value,
  opacity: isPositioned.value ? undefined : 0,
}));

let showTimeout: ReturnType<typeof setTimeout> | undefined;

const clearTimers = () => clearTimeout(showTimeout);

/** Slides the last bit out of its trigger, on whichever side it has room. */
const transitionClasses = computed(() => {
  const directions: Record<Side, string> = {
    top: 'translate-y-1',
    bottom: '-translate-y-1',
    left: 'translate-x-1',
    right: '-translate-x-1',
  };

  return {
    enter: openedWarm.value
      ? 'transition-opacity duration-75 ease-out'
      : 'transition duration-150 ease-out',
    leave: 'transition duration-100 ease-in',
    from: openedWarm.value
      ? 'opacity-0'
      : `opacity-0 ${directions[placement.value as Side]}`,
    to: 'opacity-100 translate-0',
  };
});

const forceHide = () => {
  clearTimers();
  isVisible.value = false;
};

const openNow = (warm: boolean) => {
  if (props.disabled || !props.content) return;
  openedWarm.value = warm;
  claimActiveTooltip(forceHide);
  isVisible.value = true;
};

const showOnHover = () => {
  if (props.disabled || !props.content) return;
  clearTimers();

  const delay = tooltipOpenDelay();
  if (delay === 0) {
    openNow(true);
    return;
  }

  showTimeout = setTimeout(() => openNow(false), delay);
};

const showOnFocus = () => {
  clearTimers();
  openNow(true);
};

const hide = () => {
  clearTimers();
  if (isVisible.value) {
    isVisible.value = false;
    releaseActiveTooltip(forceHide);
  }
};

const immediateHide = () => {
  hide();
  coolDownTooltips();
};

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && isVisible.value) immediateHide();
};

// Only a tooltip on screen listens, so a page full of closed ones costs
// nothing on every key.
const visibleDocument = () => (isVisible.value ? document : null);
useEventListener(visibleDocument, 'keydown', handleKeydown);

onBeforeUnmount(forceHide);
</script>

<template>
  <div
    ref="triggerRef"
    class="inline-block"
    @mouseenter="showOnHover"
    @mouseleave="hide"
    @focusin="showOnFocus"
    @focusout="hide"
    @click="immediateHide"
  >
    <slot></slot>

    <Teleport to="body">
      <Transition
        :enter-active-class="transitionClasses.enter"
        :enter-from-class="transitionClasses.from"
        :enter-to-class="transitionClasses.to"
        :leave-active-class="transitionClasses.leave"
        :leave-from-class="transitionClasses.to"
        :leave-to-class="transitionClasses.from"
      >
        <div
          v-if="isVisible"
          ref="tooltipRef"
          role="tooltip"
          class="z-(--z-tooltip) pointer-events-none px-2 py-1.5 bg-action text-on-action text-xs/4 font-medium rounded-md shadow-lg whitespace-nowrap"
          :style="tooltipStyle"
        >
          {{ content }}
          <BaseKbdGroup
            v-if="shortcut"
            :keys="shortcut"
            on="action"
            class="ml-2"
          />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
