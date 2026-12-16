<script setup lang="ts">
import {
  computed,
  nextTick,
  ref,
  watch,
  type Component as PageComponent,
} from 'vue';
import { useRoute } from 'vue-router';
import { isNativeApp } from '@/api/platform';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { useSystemNavigationTransition } from '@/common/composables/useSystemNavigationTransition';
import {
  pageSlideClasses,
  shouldAnimatePageSlide,
  type PageSlideDirection,
} from '@/common/utils/pageSlide';

const props = defineProps<{
  /** On wide screens the parent renders the deepest route in its second pane. */
  detailParent?: PageComponent;
  /** The names of the page components kept alive beneath pushed ones. */
  rootPage: string | string[];
  /**
   * The names of the routes pushed onto the root page, each onto the one
   * before it.
   */
  pushedRoute: string | string[];
}>();

const route = useRoute();
const isMobile = useIsMobileViewport();
const isAnimatedBySystem = useSystemNavigationTransition();

const pushedRoutes = computed(() => [props.pushedRoute].flat());

/** How many pages lie beneath the route's: none for the root page. */
const depthOf = (name: unknown) => pushedRoutes.value.indexOf(String(name)) + 1;

const depth = ref(depthOf(route.name));
const previousDepth = ref(depth.value);
watch(
  () => route.name,
  (name) => {
    previousDepth.value = depth.value;
    depth.value = depthOf(name);
  },
);

const splitParent = computed(() =>
  depth.value === pushedRoutes.value.length ? props.detailParent : undefined,
);

const direction = computed<PageSlideDirection | null>(() => {
  if (depth.value > previousDepth.value) return 'forward';
  if (depth.value < previousDepth.value) return 'backward';
  return null;
});

// Like a page pushed onto a phone's navigation stack, a deeper page slides in
// over the one beneath it, which only shifts aside. In the web browser,
// stepping back swaps them at once so it does not double up with the browser's
// own swipe-back animation; the native apps animate both ways.
const animates = computed(
  () =>
    !props.detailParent &&
    shouldAnimatePageSlide(direction.value, {
      isMobileViewport: isMobile.value,
      isNative: isNativeApp,
      isAnimatedBySystem: isAnimatedBySystem.value,
    }),
);

const classes = computed(() => pageSlideClasses(direction.value ?? 'forward'));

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

let pinnedLeavingEl: HTMLElement | null = null;

// The entering page sets its own scroll (top for a pushed page, or the saved
// scroll of a kept-alive page returning beneath). Anchoring the leaving page to
// the difference keeps it where it stood on screen once the scroll settles.
function pinLeavingPage(el: Element) {
  if (!animates.value) return;
  startSlide(el);
  const leavingEl = el as HTMLElement;
  const leavingScrollY = window.scrollY;
  pinnedLeavingEl = leavingEl;
  leavingEl.style.top = `${-leavingScrollY}px`;
  void nextTick(() => {
    if (pinnedLeavingEl === leavingEl) {
      leavingEl.style.top = `${window.scrollY - leavingScrollY}px`;
    }
  });
}

// A kept-alive page returns with whatever inline style it left with.
function unpinLeavingPage(el: Element) {
  if (pinnedLeavingEl === el) pinnedLeavingEl = null;
  (el as HTMLElement).style.top = '';
  endSlide(el);
}
</script>

<template>
  <!-- Clipped while a page slides, so it does not widen or extend the page
       beyond its edge. -->
  <div
    class="relative flex flex-1 flex-col"
    :class="{ 'overflow-clip': isSliding }"
  >
    <RouterView v-slot="{ Component }">
      <!-- The root page stays alive behind a pushed one, so stepping back
           returns to it as it was left instead of loading it again. -->
      <Transition
        :css="animates"
        :enter-active-class="classes.enterActive"
        :enter-from-class="classes.enterFrom"
        :leave-active-class="classes.leaveActive"
        :leave-to-class="classes.leaveTo"
        @before-enter="startSlide"
        @after-enter="endSlide"
        @enter-cancelled="endSlide"
        @before-leave="pinLeavingPage"
        @after-leave="unpinLeavingPage"
        @leave-cancelled="unpinLeavingPage"
      >
        <KeepAlive :include="rootPage">
          <component :is="splitParent ?? Component" />
        </KeepAlive>
      </Transition>
    </RouterView>
  </div>
</template>
