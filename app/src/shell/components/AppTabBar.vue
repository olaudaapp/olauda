<script lang="ts">
import type { ComponentPublicInstance } from 'vue';
import type { SpringConfig } from '@/common/utils/spring';

/** The collapsed bar: as large as the page actions beside it, in px. */
const COLLAPSED_SIZE = 40;
/** The gap between the full bar and the page actions beside or above it, in px. */
const ACTIONS_GAP = 8;
/** The page actions in the full bar's row: as tall as the bar, in px. */
const INLINE_ACTION_SIZE = 60;
/**
 * How far the page scrolls down again before a bar opened by hand collapses,
 * in px: more than a finger lifting off after the tap moves it.
 */
const RECOLLAPSE_DISTANCE = 24;
/**
 * Collapsing and expanding. Just short of critically damped, so the glass
 * overshoots a hair and reads as one object changing shape.
 */
const MORPH: SpringConfig = { response: 0.5, dampingRatio: 0.82 };
/** A thousandth of the morph, far below a pixel. */
const MORPH_REST = 0.001;
/** The bar gliding between the middle and the start of its row. */
const SLIDE: SpringConfig = { response: 0.5, dampingRatio: 0.86 };
/** Tenth of a pixel; the slide is measured in px. */
const SLIDE_REST = 0.1;

/** The full bar's box in the dock, read with any scaling undone. */
interface BarGeometry {
  /** Negative where the bar reaches past the dock on a narrow screen. */
  left: number;
  width: number;
  height: number;
  dockWidth: number;
  /**
   * The selected tab's icon centre, from the bar's bottom left corner; read
   * when first needed, null where there is none.
   */
  icon?: { x: number; y: number } | null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** How far `progress` has come between `start` and `end`, from 0 to 1. */
function within(progress: number, start: number, end: number) {
  return clamp((progress - start) / (end - start), 0, 1);
}

/** A length for inline CSS, rounded so it never serialises in exponent notation. */
function px(value: number) {
  return `${Math.round(value * 100) / 100}px`;
}

function elementOf(instance: ComponentPublicInstance | null) {
  const el: unknown = instance?.$el;
  return el instanceof HTMLElement ? el : null;
}

/** The row the page actions take at full bar height, buttons and gaps between them. */
function inlineWidthOf(actions: HTMLElement) {
  const buttons = Array.from(actions.querySelectorAll('button'));
  return buttons.reduce(
    (width, button, i) =>
      width +
      Math.max(button.offsetWidth, INLINE_ACTION_SIZE) +
      (i > 0 ? ACTIONS_GAP : 0),
    0,
  );
}

function selectedIconOf(tabs: HTMLElement) {
  const icon = tabs.querySelector('label:has(input:checked) svg');
  if (!icon) return null;

  const box = tabs.getBoundingClientRect();
  const rect = icon.getBoundingClientRect();
  const scale = tabs.offsetWidth > 0 ? box.width / tabs.offsetWidth : 1;
  return {
    x: ((rect.left + rect.right) / 2 - box.left) / scale,
    y: (box.bottom - (rect.top + rect.bottom) / 2) / scale,
  };
}
</script>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
  usePreferredReducedMotion,
  useResizeObserver,
  useWindowScroll,
} from '@vueuse/core';
import { House, ListTodo, CalendarDays, Lock } from '@lucide/vue';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { Spring } from '@/common/utils/spring';
import { useIsOnScreenKeyboardOpen } from '@/common/composables/useViewport';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useTabBarHeight } from '@/shell/composables/useTabBarHeight';
import { usePageActionsHost } from '@/shell/composables/usePageActions';

const PRIVATE_TAB = 'private-todos';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const isKeyboardOpen = useIsOnScreenKeyboardOpen();
const reducedMotion = usePreferredReducedMotion();
const { withGroup } = useGroupAction();
const pageActions = usePageActionsHost();

/** Each tab's id is the name of the route it opens. */
const tabs = computed<NavItem[]>(() => [
  { id: 'group-dashboard', label: t('dashboard.title'), icon: House },
  { id: 'group-tasks', label: t('tasks.list.title'), icon: ListTodo },
  {
    id: 'group-schedule',
    label: t('schedule.short_title'),
    icon: CalendarDays,
  },
  {
    id: PRIVATE_TAB,
    label: t('todos.short_title'),
    icon: Lock,
  },
]);

/** The tab being navigated to, shown as selected until the navigation settles. */
const pendingTab = ref<string | null>(null);

const routeTab = computed(() => {
  const current = route.meta.navItem ?? route.name;
  return tabs.value.find((tab) => tab.id === current)?.id ?? null;
});
const activeTab = computed(() => pendingTab.value ?? routeTab.value);
const activeIcon = computed(
  () => tabs.value.find((tab) => tab.id === activeTab.value)?.icon,
);

async function openTab(name: string, location: RouteLocationRaw) {
  const isSwitchingTab = routeTab.value !== name;
  pendingTab.value = name;
  try {
    const failure = await router.push(location);
    // Another tab opens at its top, like a native tab bar. Tapping the current
    // tab, e.g. from an opened task, leaves the page to restore its own place.
    if (!failure && isSwitchingTab) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  } finally {
    // A blocked or failed navigation hands the selection back to the route,
    // unless a later tap has already claimed it.
    if (pendingTab.value === name) pendingTab.value = null;
  }
}

function selectTab(name: string) {
  if (name === PRIVATE_TAB) {
    void openTab(name, { name });
    return;
  }
  // The private page has no :groupId to inherit, so group tabs pass it explicitly.
  withGroup((groupId) => void openTab(name, { name, params: { groupId } }));
}

const hasActions = computed(() => pageActions.count.value > 0);
const isBarLeaving = ref(false);

// ─── Sharing a row ───────────────────────────────────────────────────────────

/*
 * Where the bar has reached its widest and room is left beside it, the page
 * actions grow to its height and sit in its row for good: the bar on the
 * left, the actions on the right.
 */
const navRef = useTemplateRef<HTMLElement>('nav');
const barRef = useTemplateRef<HTMLElement>('bar');
const rowWidth = ref(0);
const barMaxWidth = ref(Infinity);
const actionsInlineWidth = ref(0);

function measureRow() {
  const nav = navRef.value;
  if (nav) {
    const { paddingLeft, paddingRight } = getComputedStyle(nav);
    rowWidth.value =
      nav.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  }
  const maxWidth = barRef.value && getComputedStyle(barRef.value).maxWidth;
  if (maxWidth) barMaxWidth.value = parseFloat(maxWidth) || Infinity;
  const actions = pageActions.dockTarget.value;
  if (actions) actionsInlineWidth.value = inlineWidthOf(actions);
}

const isInline = computed(
  () =>
    !!routeTab.value &&
    hasActions.value &&
    rowWidth.value >=
      barMaxWidth.value + ACTIONS_GAP + actionsInlineWidth.value,
);

watch(
  isInline,
  (inline) => {
    pageActions.isDockInline.value = inline;
  },
  { immediate: true },
);
useResizeObserver([navRef, barRef, pageActions.dockTarget], measureRow);
watch([routeTab, hasActions], measureRow, { flush: 'post' });

// ─── Collapsing ──────────────────────────────────────────────────────────────

/*
 * With page actions stacked above it, the full bar only shows at the very top
 * of the page. Scrolled, it collapses into a button holding the selected
 * tab's icon, and the actions settle into one row with it. Opened by hand, it
 * stays open until the page scrolls on down.
 */
const { y: scrollY } = useWindowScroll();
const isOpenedByHand = ref(false);
let topmostScrollSinceOpened = 0;

const isCollapsed = computed(
  () =>
    !!routeTab.value &&
    hasActions.value &&
    !isInline.value &&
    scrollY.value > 0 &&
    !isOpenedByHand.value,
);

watch(scrollY, (scroll) => {
  if (!isOpenedByHand.value) return;
  topmostScrollSinceOpened = Math.min(topmostScrollSinceOpened, scroll);
  if (scroll <= 0 || scroll - topmostScrollSinceOpened > RECOLLAPSE_DISTANCE) {
    isOpenedByHand.value = false;
  }
});

const tabsRef = useTemplateRef<ComponentPublicInstance>('tabs');

function expand(event: MouseEvent) {
  isOpenedByHand.value = true;
  topmostScrollSinceOpened = scrollY.value;

  // From the keyboard, focus follows the button into the tabs it opened.
  if (event.detail === 0) {
    void nextTick(() =>
      elementOf(tabsRef.value)
        ?.querySelector<HTMLInputElement>('input:checked')
        ?.focus(),
    );
  }
}

// ─── Morph ───────────────────────────────────────────────────────────────────

const dockRef = useTemplateRef<HTMLElement>('dock');
const capsuleRef = useTemplateRef<HTMLElement>('capsule');
const wideLensRef = useTemplateRef<HTMLElement>('wideLens');
const wideRefractionRef =
  useTemplateRef<ComponentPublicInstance>('wideRefraction');
const narrowRefractionRef =
  useTemplateRef<ComponentPublicInstance>('narrowRefraction');
const iconRef = useTemplateRef<HTMLElement>('icon');

// The morph lives outside Vue's reactivity, like BaseTabs' pill: it changes
// every frame, and only touches a few style properties.
const morph = new Spring(MORPH, MORPH_REST);
/** How far the bar still sits from where its row puts it, in px. */
const slide = new Spring(SLIDE, SLIDE_REST);
if (isCollapsed.value) morph.jump(1);

let bar: BarGeometry | null = null;
let frameId = 0;

function progressNow() {
  return morph.sample(performance.now())[0];
}

function measure() {
  const tabsEl = elementOf(tabsRef.value);
  const dock = dockRef.value;
  bar =
    routeTab.value && tabsEl && dock
      ? {
          left: tabsEl.offsetLeft,
          width: tabsEl.offsetWidth,
          height: tabsEl.offsetHeight,
          dockWidth: dock.clientWidth,
        }
      : null;
  paint(progressNow());
}

/**
 * Draws the bar `progress` of the way to collapsed. One glass surface shrinks
 * from the bar's box towards its bottom left corner, clipping the tabs, which
 * fade out early, while the selected tab's icon travels with it into the
 * button. The refraction map only fits one size, so a map for each end
 * crossfades instead of being repainted every frame. Only the glass layers
 * themselves change opacity: on anything around them, it would cut them off
 * from the page behind.
 */
function paint(progress: number) {
  const actions = pageActions.dockTarget.value;
  const tabsEl = elementOf(tabsRef.value);
  const capsule = capsuleRef.value;
  const wideLens = wideLensRef.value;
  const icon = iconRef.value;
  if (!bar || !tabsEl || !capsule || !wideLens || !icon) {
    actions?.style.removeProperty('translate');
    return;
  }

  if (bar.icon === undefined) bar.icon = selectedIconOf(tabsEl);

  const rest = 1 - progress;
  const left = bar.left * rest;
  const width = COLLAPSED_SIZE + (bar.width - COLLAPSED_SIZE) * rest;
  const height = COLLAPSED_SIZE + (bar.height - COLLAPSED_SIZE) * rest;
  // The glass's edges, measured in from the full bar's.
  const insetLeft = left - bar.left;
  const insetTop = bar.height - height;
  const insetRight = bar.width - insetLeft - width;

  capsule.style.left = px(left);
  capsule.style.width = px(width);
  capsule.style.height = px(height);

  tabsEl.style.clipPath = `inset(${px(insetTop)} ${px(insetRight)} 0 ${px(insetLeft)} round 9999px)`;
  tabsEl.style.opacity = `${1 - within(progress, 0, 0.4)}`;

  wideLens.style.width = px(bar.width);
  wideLens.style.height = px(bar.height);
  const wideRefraction = elementOf(wideRefractionRef.value);
  if (wideRefraction) {
    wideRefraction.style.clipPath = `inset(${px(insetTop)} ${px(bar.width - width)} 0 0 round 9999px)`;
    wideRefraction.style.opacity = `${1 - within(progress, 0, 0.5)}`;
  }
  const narrowRefraction = elementOf(narrowRefractionRef.value);
  if (narrowRefraction) {
    narrowRefraction.style.opacity = `${within(progress, 0.5, 1)}`;
  }

  const from = bar.icon ?? {
    x: COLLAPSED_SIZE / 2 - bar.left,
    y: COLLAPSED_SIZE / 2,
  };
  icon.style.translate = `${px((bar.left + from.x - COLLAPSED_SIZE / 2) * rest)} ${px((COLLAPSED_SIZE / 2 - from.y) * rest)}`;
  icon.style.opacity = `${within(progress, 0.2, 0.7)}`;

  // Above the bar's right end, down into the collapsed bar's row; beside
  // the bar, they stay where the row puts them.
  if (isInline.value) {
    actions?.style.removeProperty('translate');
  } else {
    actions?.style.setProperty(
      'translate',
      `${px((bar.left + bar.width - bar.dockWidth) * rest)} ${px(-(bar.height + ACTIONS_GAP) * rest)}`,
    );
  }
}

function paintSlide(offset: number) {
  const el = barRef.value;
  if (!el) return;
  if (offset === 0) el.style.removeProperty('translate');
  else el.style.translate = `${px(offset)} 0`;
}

function frame(now: number) {
  frameId = 0;
  const [progress, moving] = morph.settle(now);
  paint(progress);
  const [offset, sliding] = slide.settle(now);
  paintSlide(offset);
  if (moving || sliding) schedule();
}

function schedule() {
  if (!frameId) frameId = requestAnimationFrame(frame);
}

watch(isCollapsed, (collapsed) => {
  const target = collapsed ? 1 : 0;
  if (reducedMotion.value === 'reduce') {
    morph.jump(target);
    paint(target);
    return;
  }
  // Turning back mid-way keeps the momentum, so the motion bends round
  // instead of starting over.
  morph.retarget(target, performance.now());
  schedule();
});

// Another tab's icon sits elsewhere in the bar.
watch(
  activeTab,
  () => {
    if (bar) bar.icon = undefined;
    paint(progressNow());
  },
  { flush: 'post' },
);

watch([routeTab, isInline], measure, { flush: 'post' });

// Joining the page actions' row moves the bar from the middle to the start,
// and back on leaving it. It glides over from wherever it was, keeping the
// speed of a glide still under way.
watch(
  isInline,
  async () => {
    const el = barRef.value;
    if (!el) return;
    const before = el.getBoundingClientRect().left;
    const [offset, velocity] = slide.sample(performance.now());

    await nextTick();
    if (barRef.value !== el) return;
    if (reducedMotion.value === 'reduce') {
      slide.jump(0);
      paintSlide(0);
      return;
    }
    // Still drawn at `offset`, so the new place in the row is `after - offset`.
    const after = el.getBoundingClientRect().left;
    slide.launch(before - after + offset, velocity, 0, performance.now());
    paintSlide(slide.sample(performance.now())[0]);
    schedule();
  },
  { flush: 'pre' },
);
useResizeObserver([dockRef, computed(() => elementOf(tabsRef.value))], measure);
// A page's actions arrive without resizing anything, but still need placing.
watch(hasActions, () => paint(progressNow()), { flush: 'post' });

onMounted(measure);
onBeforeUnmount(() => {
  cancelAnimationFrame(frameId);
  frameId = 0;
});

useTabBarHeight(navRef);
</script>

<template>
  <!-- Spans the full width for the safe-area math, but only the bar and the
       page actions take pointer events, so the margin around them stays
       tappable. Like a native tab bar, it reaches into the bottom safe area:
       that space only keeps the home indicator clear, which the margin
       already does. Too narrow for its tabs' full padding, the bar reaches
       into the side margins instead, overflowing the dock evenly, before it
       crams them. It slides off the bottom edge the same way. Only transforms
       move around the glass: opacity or a filter would make an ancestor a
       backdrop root, and the glass would lose the page behind it. -->
  <div
    v-show="!isKeyboardOpen && (routeTab || hasActions || isBarLeaving)"
    ref="nav"
    class="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-tab-bar) flex justify-center pt-2 pr-(--tab-bar-inset-right) pb-[max(--spacing(2),min(var(--tab-bar-margin),env(safe-area-inset-bottom)))] pl-(--tab-bar-inset-left) lg:hidden print:hidden"
  >
    <div
      ref="dock"
      class="relative flex w-full"
      :class="[
        isInline ? 'justify-start' : 'max-w-md justify-center',
        { 'min-h-10': hasActions },
      ]"
    >
      <Transition
        enter-active-class="transition-[translate,scale] duration-600 ease-(--ease-spring)"
        leave-active-class="transition-[translate,scale] duration-250 ease-[cubic-bezier(0.5,0,1,1)]"
        enter-from-class="translate-y-[calc(100%+--spacing(6))] scale-90"
        leave-to-class="translate-y-[calc(100%+--spacing(6))] scale-90"
        @before-leave="isBarLeaving = true"
        @after-leave="isBarLeaving = false"
        @leave-cancelled="isBarLeaving = false"
      >
        <nav
          v-if="routeTab"
          ref="bar"
          :aria-label="t('shell.tab_bar.label')"
          class="relative flex w-full max-w-md origin-bottom justify-center"
        >
          <div
            ref="capsule"
            class="absolute bottom-0 left-0"
            aria-hidden="true"
          >
            <div ref="wideLens" class="absolute bottom-0 left-0">
              <BaseGlassRefraction ref="wideRefraction" />
            </div>
            <div class="absolute bottom-0 left-0 size-10">
              <BaseGlassRefraction ref="narrowRefraction" />
            </div>
            <BaseGlass :refraction="false" />
          </div>

          <BaseTabs
            ref="tabs"
            class="min-w-[min(var(--tabs-natural-width,0px),100%+2*var(--tab-bar-reach))] shrink-0"
            :class="isCollapsed ? 'pointer-events-none' : 'pointer-events-auto'"
            :inert="isCollapsed"
            variant="tab-bar"
            :surface="false"
            :items="tabs"
            :active-id="activeTab ?? ''"
            @change="selectTab"
          />

          <button
            v-wave
            type="button"
            class="absolute bottom-0 left-0 size-10 cursor-pointer rounded-full text-on-ghost hover-overlay touch-target after:min-h-12 after:min-w-12"
            :class="isCollapsed ? 'pointer-events-auto' : 'pointer-events-none'"
            :inert="!isCollapsed"
            :aria-label="t('shell.tab_bar.actions.expand')"
            @click="expand"
          >
            <span
              ref="icon"
              class="flex size-full items-center justify-center opacity-0"
            >
              <component
                :is="activeIcon"
                v-if="activeIcon"
                :size="24"
                :stroke-width="1.8"
                aria-hidden="true"
              />
            </span>
          </button>
        </nav>
      </Transition>

      <div
        :ref="pageActions.dockTarget"
        class="pointer-events-auto absolute right-0 bottom-0"
      ></div>
    </div>
  </div>
</template>
