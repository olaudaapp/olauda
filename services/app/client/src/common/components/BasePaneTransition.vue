<script setup lang="ts">
import { computed, ref } from 'vue';
import { isNativeApp } from '@/api/platform';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { useSystemNavigationTransition } from '@/common/composables/useSystemNavigationTransition';
import {
  pageSlideClasses,
  shouldAnimatePageSlide,
  type PageSlideDirection,
} from '@/common/utils/pageSlide';

const props = defineProps<{
  /** Changing it pushes the new pane on, or pops back to it. */
  paneKey: string;
  direction: PageSlideDirection;
}>();

const isMobile = useIsMobileViewport();
const isAnimatedBySystem = useSystemNavigationTransition();

// The pane on top slides across the full width, the one beneath only shifts
// aside, like a phone's navigation stack. Wider screens swap panes at once,
// and in the web browser going back swaps at once so it does not double up
// with the browser's own swipe-back animation.
const animates = computed(() =>
  shouldAnimatePageSlide(props.direction, {
    isMobileViewport: isMobile.value,
    isNative: isNativeApp,
    isAnimatedBySystem: isAnimatedBySystem.value,
  }),
);

const classes = computed(() => pageSlideClasses(props.direction));

const slidingEls = new Set<Element>();
const isSliding = ref(false);

function startSlide(el: Element) {
  if (!animates.value) return;
  slidingEls.add(el);
  isSliding.value = true;
}

function endSlide(el: Element) {
  slidingEls.delete(el);
  if (slidingEls.size === 0) isSliding.value = false;
}

// Panes scroll with the page, so content passes beneath the header. The next
// one opens at the top, so the leaving one is shifted up by as far as it was
// scrolled, to stay where it was on screen.
function pinLeavingPane(el: Element) {
  if (!animates.value) return;
  startSlide(el);
  (el as HTMLElement).style.top = `${-window.scrollY}px`;
}

function unpinLeavingPane(el: Element) {
  (el as HTMLElement).style.top = '';
  endSlide(el);
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}
</script>

<template>
  <!-- Clipped while a pane slides, so it does not widen or extend the page
       beyond its edge. -->
  <div
    class="relative flex flex-1 flex-col"
    :class="{ 'overflow-clip': isSliding }"
  >
    <Transition
      :css="animates"
      :enter-active-class="classes.enterActive"
      :enter-from-class="classes.enterFrom"
      :leave-active-class="classes.leaveActive"
      :leave-to-class="classes.leaveTo"
      @before-enter="startSlide"
      @after-enter="endSlide"
      @enter-cancelled="endSlide"
      @before-leave="pinLeavingPane"
      @after-leave="unpinLeavingPane"
      @leave-cancelled="unpinLeavingPane"
      @enter="scrollToTop"
    >
      <div :key="paneKey" class="flex flex-1 flex-col bg-canvas">
        <slot />
      </div>
    </Transition>
  </div>
</template>
