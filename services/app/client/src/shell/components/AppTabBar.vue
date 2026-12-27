<script lang="ts">
import type { ComponentPublicInstance } from 'vue';
import type { SpringConfig } from '@/common/utils/spring';
import type { FadeWindow } from '@/shell/utils/tabBarFade';
import type { DockSide } from '@/shell/utils/dockedActions';
import {
  ACTIONS_GAP,
  collapsedBarLeft,
  roomFor,
  type ActionWidths,
} from '@/shell/utils/tabBarRow';

/** The page actions in the full bar's row: as tall as the bar, in px. */
const INLINE_ACTION_SIZE = 60;
/** The page actions beside a collapsed bar: as tall as it, in px. */
const COLLAPSED_ACTION_SIZE = 48;
/** The page actions beside a bar whose icons sit beside their labels: as tall as it, in px. */
const ROW_ACTION_SIZE = 40;
/**
 * Tailwind's `sm`. From here on BaseTabs lays the bar's icons beside their
 * labels in a bar low enough that it never collapses.
 */
const ROW_LAYOUT_QUERY = '(width >= 640px)';
/** How far the page actions swing out on their way into the row, in px. */
const ACTIONS_ARC = 10;
/** Below 1, the swing peaks before halfway, where the bar gives most way. */
const ACTIONS_ARC_SKEW = 0.75;
/**
 * How early the bar draws in for actions coming down at both ends. It gives up
 * little room at either, so moving evenly it would still be in their way.
 */
const DRAW_IN_POWER = 4;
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
/**
 * How blurred a tab, icon or label is once faded out, in px: it dissolves
 * rather than only turning transparent.
 */
const FADE_BLUR = 6;
/**
 * The eye notices the first px of blur far more than the last, so a radius
 * growing evenly looks like it jumps in, then stalls. Grown along this power,
 * it starts slow and reads as dissolving evenly.
 */
const BLUR_CURVE = 2;
/** Into the tabs' icons, their labels fade over this much of the morph. */
const LABELS_FADE: FadeWindow = { collapsing: 0.6, expanding: 0.9 };
/**
 * Into the single button, the pill is gone after this much of the morph: well
 * before the glass, closing in on a circle, has no room for its shape.
 */
const PILL_FADE_END = 0.3;
/** How long after a swipe the click its pointer may still produce is swallowed, in ms. */
const CLICK_SUPPRESS_WINDOW = 400;

const CAPTURE = { capture: true } as const;
/** The bar springing back after a pill pulled it out: matched to BaseTabs' release spring. */
const STRETCH: SpringConfig = { response: 0.36, dampingRatio: 0.82 };
/** Tenth of a pixel; the stretch is measured in px. */
const STRETCH_REST = 0.1;
/** As above, for the collapsed bar moving over. */
const SLIDE_REST = 0.1;
/** The most a pill pushed past the bar's ends pulls its glass out, in px. */
const STRETCH_LIMIT = 8;
/** The least the stand-in pill keeps clear of the glass's edges, in px, matching `p-1`. */
const PILL_INSET = 4;

interface Point {
  x: number;
  y: number;
}

/** An icon of the collapsed bar, and its resting centres in the collapsed and full bars. */
interface Flight {
  el: HTMLElement;
  /** Centre x in the full bar, in px from the bar's left edge. */
  startX: number;
  /** Centre x in the collapsed bar, in px from the bar's left edge. */
  endX: number;
  dy: number;
}

/** The full bar's box in the dock, read with any scaling undone. */
interface BarGeometry {
  /** Negative where the bar reaches past the dock on a narrow screen. */
  left: number;
  width: number;
  height: number;
  dockWidth: number;
  /** Where the collapsed bar rests, along the bottom, and its size. */
  collapsedLeft: number;
  collapsedWidth: number;
  collapsedHeight: number;
  /** Read when first needed, once the tabs have settled into place. */
  flights?: Flight[];
  /** Read when first needed; null where the bar collapses into one button. */
  standIn?: StandIn | null;
}

/** The pill drawn in the collapsed icons, in px from the bar's top left corner. */
interface StandIn {
  /** Where the tabs' row starts, which the full bar's pill is measured from. */
  row: Point;
  /** Around the selected icon, once collapsed, from the collapsed bar's left edge. */
  resting: Box;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A page action the bar grows out of as it enters, or collapses into as it
 * leaves, instead of sliding.
 */
interface CarriedAction {
  button: HTMLButtonElement;
  /** Its left edge, in px from the dock's. */
  left: number;
  /** A copy of its icon, which the collapsed bar shows on the way. */
  icon: Node;
}

/** An arriving page action, kept out of sight until the bar has become it. */
interface HeldAction extends CarriedAction {
  reveal: () => void;
}

/** How far `progress` has come between `start` and `end`, from 0 to 1. */
function within(progress: number, start: number, end: number) {
  return clamp((progress - start) / (end - start), 0, 1);
}

/** A length for inline CSS, rounded so it never serialises in exponent notation. */
function px(value: number) {
  return `${Math.round(value * 100) / 100}px`;
}

/**
 * Shows `el` as far as `visibility` from 0 to 1, blurring it on the way out.
 * Fully shown or gone, it drops the filter, which would only cost paint.
 */
function paintFade(el: HTMLElement, visibility: number) {
  el.style.opacity = `${visibility}`;
  if (visibility <= 0 || visibility >= 1) el.style.removeProperty('filter');
  else el.style.filter = `blur(${fadeBlur(1 - visibility)})`;
}

/** The blur of something `gone` of the way from shown to faded out. */
function fadeBlur(gone: number) {
  return px(gone ** BLUR_CURVE * FADE_BLUR);
}

function elementOf(instance: ComponentPublicInstance | null) {
  const el: unknown = instance?.$el;
  return el instanceof HTMLElement ? el : null;
}

/** The actions that stand at the bar's end, such as the button to create something. */
function isTrailingAction(button: HTMLElement) {
  return !!button.closest('[data-page-actions-trailing]');
}

/**
 * The row the page actions at each end take at `size`, buttons and gaps
 * between them. A round button grows to the size; one with a label is wider
 * already.
 */
function actionWidthsAt(actions: HTMLElement, size: number): ActionWidths {
  const widths: ActionWidths = { start: 0, end: 0 };
  for (const button of actions.querySelectorAll('button')) {
    const side = isTrailingAction(button) ? 'end' : 'start';
    const labelWidth =
      button.offsetWidth > button.offsetHeight ? button.offsetWidth : 0;
    widths[side] +=
      Math.max(labelWidth, size) + (widths[side] > 0 ? ACTIONS_GAP : 0);
  }
  return widths;
}

/** The centres of `els`, from the bottom left corner of `frame`, with its scaling undone. */
function centresIn(frame: HTMLElement, els: Element[]): Point[] {
  const box = frame.getBoundingClientRect();
  const scale = drawnScale(frame, box);
  return els.map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      x: ((rect.left + rect.right) / 2 - box.left) / scale,
      y: (box.bottom - (rect.top + rect.bottom) / 2) / scale,
    };
  });
}

/** The box of `el`, from the top left corner of `frame`, with its scaling undone. */
function boxIn(frame: HTMLElement, el: Element): Box {
  const box = frame.getBoundingClientRect();
  const scale = drawnScale(frame, box);
  const rect = el.getBoundingClientRect();
  return {
    left: (rect.left - box.left) / scale,
    top: (rect.top - box.top) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** How much `el` is drawn scaled by the transforms around it, from its `box`. */
function drawnScale(el: HTMLElement, box: DOMRect) {
  return el.offsetWidth > 0 ? box.width / el.offsetWidth : 1;
}

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

/**
 * The icon inside each of `landings`, with its resting centres in both the
 * collapsed bar and the full bar. `sources` are measured relative to `tabsEl`
 * with any horizontal stretch undone so measuring mid-overdrag never bakes a
 * stretch offset into `startX`.
 */
function flightsOf(
  frame: HTMLElement,
  tabsEl: HTMLElement,
  tabsLeft: number,
  landings: HTMLElement[],
  sources: Element[],
): Flight[] {
  const to = centresIn(frame, landings);
  const frameBox = frame.getBoundingClientRect();
  const frameScale = drawnScale(frame, frameBox);
  const tabsBox = tabsEl.getBoundingClientRect();
  const tabsScaleX = drawnScale(tabsEl, tabsBox);
  const from = sources.map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      x: tabsLeft + ((rect.left + rect.right) / 2 - tabsBox.left) / tabsScaleX,
      y: (frameBox.bottom - (rect.top + rect.bottom) / 2) / frameScale,
    };
  });
  return landings.flatMap((landing, i) => {
    const el = landing.firstElementChild;
    const start = from[i];
    const end = to[i]!;
    if (!(el instanceof HTMLElement)) return [];
    return [
      {
        el,
        startX: start ? start.x : end.x,
        endX: end.x,
        dy: start ? end.y - start.y : 0,
      },
    ];
  });
}
</script>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import {
  useMediaQuery,
  usePreferredReducedMotion,
  useResizeObserver,
  useWindowScroll,
} from '@vueuse/core';
import { Spring, springMatchingOvershoot } from '@/common/utils/spring';
import { tabIcon } from '@/common/utils/tabIcon';
import {
  lockAxis,
  rubberBand,
  SCROLL_EDGE_STIFFNESS,
} from '@/common/utils/gesture';
import { useIsOnScreenKeyboardOpen } from '@/common/composables/useViewport';
import { useGroupTabs } from '@/shell/composables/useGroupTabs';
import { useTabBarHeight } from '@/shell/composables/useTabBarHeight';
import { useTabBarScroll } from '@/shell/composables/useTabBarScroll';
import { usePageActionsHost } from '@/shell/composables/usePageActions';
import { useDockedActionsMorph } from '@/shell/composables/useDockedActionsMorph';
import { fadeStartFrom, visibilityAt } from '@/shell/utils/tabBarFade';
import {
  clipAroundCapsule,
  GLASS_SHADOW_REACH,
} from '@/common/utils/shadowClip';
import { clamp } from '@/common/utils/clamp';

const { t } = useI18n();
const isKeyboardOpen = useIsOnScreenKeyboardOpen();
const reducedMotion = usePreferredReducedMotion();
const isRowLayout = useMediaQuery(ROW_LAYOUT_QUERY);
const pageActions = usePageActionsHost();

const { tabs, routeTab, openTab } = useGroupTabs();

/** The tab being navigated to, shown as selected until the navigation settles. */
const pendingTab = ref<string | null>(null);

/** The tab the bar keeps showing while it collapses into the next page's action. */
const heldTab = ref<string | null>(null);
const shownTab = computed(() => routeTab.value ?? heldTab.value);
const activeTab = computed(() => pendingTab.value ?? shownTab.value);
const activeIcon = computed(
  () => tabs.value.find((tab) => tab.id === activeTab.value)?.icon,
);

async function selectTab(name: string) {
  pendingTab.value = name;
  try {
    await openTab(name);
  } finally {
    // A blocked or failed navigation hands the selection back to the route,
    // unless a later tap has already claimed it.
    if (pendingTab.value === name) pendingTab.value = null;
  }
}

const hasActions = computed(() => pageActions.count.value > 0);
const isBarLeaving = ref(false);

// ─── Sharing a row ───────────────────────────────────────────────────────────

/*
 * As beside the iOS app's own bar (NativeTabsController.swift), the page's
 * actions stand at the bar's start and those that stay from page to page, such
 * as the button to create something, at its end: above the full bar, so the
 * two make a U with it. The bar always stays in the middle. Where it has
 * reached its widest and the room either side of it still holds the actions
 * there, they grow to its height and sit in its row for good, at the row's
 * ends. On a page without a bar, all of them stand together at the end.
 */
const navRef = useTemplateRef<HTMLElement>('nav');
const barRef = useTemplateRef<HTMLElement>('bar');
const iconsRef = useTemplateRef<HTMLElement>('icons');
const rowWidth = ref(0);
const barMaxWidth = ref(Infinity);
const iconsWidth = ref(Infinity);
const inlineActions = shallowRef<ActionWidths>({ start: 0, end: 0 });
const actionsBesideCollapsed = shallowRef<ActionWidths>({ start: 0, end: 0 });

function measureRow() {
  const nav = navRef.value;
  if (nav) {
    const { paddingLeft, paddingRight } = getComputedStyle(nav);
    rowWidth.value =
      nav.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  }
  const maxWidth = barRef.value && getComputedStyle(barRef.value).maxWidth;
  if (maxWidth) barMaxWidth.value = parseFloat(maxWidth) || Infinity;
  if (iconsRef.value) iconsWidth.value = iconsRef.value.offsetWidth;
  const actions = pageActions.dockTarget.value;
  if (actions) {
    inlineActions.value = actionWidthsAt(
      actions,
      isRowLayout.value ? ROW_ACTION_SIZE : INLINE_ACTION_SIZE,
    );
    actionsBesideCollapsed.value = actionWidthsAt(
      actions,
      COLLAPSED_ACTION_SIZE,
    );
  }
}

const isInline = computed(
  () =>
    !!routeTab.value &&
    hasActions.value &&
    (rowWidth.value - barMaxWidth.value) / 2 >=
      roomFor(Math.max(inlineActions.value.start, inlineActions.value.end)),
);

/** The dock's width off the full bar's row, where it is no wider than the bar. */
const narrowDockWidth = computed(() =>
  Math.min(rowWidth.value, barMaxWidth.value),
);

/** Whether a collapsed bar `width` px wide fits between the actions at both ends. */
function fitsBetweenActions(width: number) {
  const { start, end } = actionsBesideCollapsed.value;
  return roomFor(start) + width + roomFor(end) <= narrowDockWidth.value;
}

/**
 * Where the tabs' icons alone fit beside the page actions, the bar collapses
 * into them instead of into a single button, and the actions match their
 * height.
 */
const keepsIcons = computed(
  () =>
    !!routeTab.value &&
    hasActions.value &&
    !isInline.value &&
    fitsBetweenActions(iconsWidth.value),
);

// Off the full bar's row, the actions match the collapsed bar, icons or single
// button alike, and keep that size without a bar beside them. Beside a bar
// laid out in a row, they match its height.
watch(
  [isInline, isRowLayout],
  ([inline, row]) => {
    pageActions.dockSize.value = row ? 'md' : inline ? 'xl' : 'lg';
  },
  { immediate: true },
);
useResizeObserver([navRef, barRef, pageActions.dockTarget], measureRow);
watch([routeTab, hasActions, isRowLayout], measureRow, { flush: 'post' });

// ─── Collapsing ──────────────────────────────────────────────────────────────

/*
 * With page actions stacked above it, the full bar only shows at the very top
 * of the page. Scrolled, it collapses into its tabs' icons, or into a button
 * holding the selected tab's icon where those don't fit, and the actions
 * settle into one row with it, at either end. A screen too narrow for that row
 * keeps the full bar. Opened by hand, it stays open until the page scrolls on
 * down.
 */
const { y: scrollY } = useWindowScroll();
const isOpenedByHand = ref(false);
let topmostScrollSinceOpened = 0;

/**
 * Whether the page is scrolled into its content. Safari's rubber band can
 * pull a page that has nowhere to scroll, or one already at its end, past
 * where it can rest; that counts only as far as the page reaches.
 */
const isScrolledIn = computed(() => {
  const end =
    document.documentElement.scrollHeight -
    document.documentElement.clientHeight;
  return Math.min(scrollY.value, end) > 0;
});

const isCollapsed = computed(
  () =>
    !!routeTab.value &&
    hasActions.value &&
    !isInline.value &&
    !isRowLayout.value &&
    fitsBetweenActions(COLLAPSED_ACTION_SIZE) &&
    isScrolledIn.value &&
    !isOpenedByHand.value,
);

watch(scrollY, (scroll) => {
  if (!isOpenedByHand.value) return;
  topmostScrollSinceOpened = Math.min(topmostScrollSinceOpened, scroll);
  if (scroll <= 0 || scroll - topmostScrollSinceOpened > RECOLLAPSE_DISTANCE) {
    isOpenedByHand.value = false;
  }
});

// Infinite lists such as the schedule's months jump the window into the middle
// of their content without the user scrolling; carry an open bar across.
useTabBarScroll((scroll) => {
  const end =
    document.documentElement.scrollHeight -
    document.documentElement.clientHeight;
  const wasOpen = Math.min(window.scrollY, end) <= 0 || isOpenedByHand.value;
  scroll();
  const nextScroll = window.scrollY;
  if (wasOpen && nextScroll > 0) {
    isOpenedByHand.value = true;
    topmostScrollSinceOpened = nextScroll;
  } else if (nextScroll <= 0) {
    isOpenedByHand.value = false;
  }
});

const tabsRef = useTemplateRef<
  ComponentPublicInstance & {
    grab: (event: PointerEvent) => boolean;
    pillBox: () => Box | null;
  }
>('tabs');

function expand(event: MouseEvent) {
  isOpenedByHand.value = true;
  topmostScrollSinceOpened = scrollY.value;

  // From the keyboard, focus follows the button into the tabs it opened.
  if (event.detail === 0) {
    void nextTick(() =>
      elementOf(tabsRef.value)
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.focus(),
    );
  }
}

/**
 * Another tab's icon opens the bar and picks that tab in one motion: the pill
 * leaves the icon it sat on and grows into the full bar's, already on its way
 * to the new tab. The selected tab's icon only opens the bar, like the single
 * button.
 */
function selectIcon(id: string, event: MouseEvent) {
  expand(event);
  if (id !== activeTab.value) void selectTab(id);
}

// ─── Swiping ─────────────────────────────────────────────────────────────────

/*
 * A sideways swipe on the collapsed bar opens it at once and hands the finger
 * to the full bar's pill mid-gesture, as if it had pressed the tabs there.
 * One that sets off up or down stays the page's scroll.
 */
let swipe: { pointerId: number; startX: number; startY: number } | null = null;
let suppressClicksUntil = 0;

function onCollapsedPointerDown(event: PointerEvent) {
  if (swipe || !event.isPrimary || event.button !== 0) return;
  swipe = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
  };
  window.addEventListener('pointermove', onSwipeMove, CAPTURE);
  window.addEventListener('pointerup', onSwipeEnd, CAPTURE);
  window.addEventListener('pointercancel', onSwipeEnd, CAPTURE);
}

function onSwipeMove(event: PointerEvent) {
  if (!swipe || event.pointerId !== swipe.pointerId) return;
  const axis = lockAxis(
    event.clientX - swipe.startX,
    event.clientY - swipe.startY,
  );
  if (!axis) return;

  stopSwipe();
  if (axis === 'y' || !isCollapsed.value) return;

  suppressClicksUntil = performance.now() + CLICK_SUPPRESS_WINDOW;
  isOpenedByHand.value = true;
  topmostScrollSinceOpened = scrollY.value;
  // The tabs take pointers once the bar is open, a render away.
  void nextTick(() => tabsRef.value?.grab(event));
}

function onSwipeEnd(event: PointerEvent) {
  if (swipe && event.pointerId === swipe.pointerId) stopSwipe();
}

function stopSwipe() {
  swipe = null;
  window.removeEventListener('pointermove', onSwipeMove, CAPTURE);
  window.removeEventListener('pointerup', onSwipeEnd, CAPTURE);
  window.removeEventListener('pointercancel', onSwipeEnd, CAPTURE);
}

/** A swipe that ends back on the collapsed bar must not also tap it. */
function onCollapsedClickCapture(event: MouseEvent) {
  if (performance.now() > suppressClicksUntil) return;
  suppressClicksUntil = 0;
  event.preventDefault();
  event.stopImmediatePropagation();
}

// ─── Morph ───────────────────────────────────────────────────────────────────

const dockRef = useTemplateRef<HTMLElement>('dock');
const capsuleRef = useTemplateRef<HTMLElement>('capsule');
const wideLensRef = useTemplateRef<HTMLElement>('wideLens');
const wideRefractionRef =
  useTemplateRef<ComponentPublicInstance>('wideRefraction');
const collapsedLensRef = useTemplateRef<HTMLElement>('collapsedLens');
const collapsedRefractionRef = useTemplateRef<ComponentPublicInstance>(
  'collapsedRefraction',
);
const toggleRef = useTemplateRef<HTMLElement>('toggle');
const standInRef = useTemplateRef<HTMLElement>('standIn');

// The morph lives outside Vue's reactivity, like BaseTabs' pill: it changes
// every frame, and only touches a few style properties.
const morph = new Spring(MORPH, MORPH_REST);
if (isCollapsed.value) morph.jump(1);
/**
 * The form the bar collapses into. It only follows `keepsIcons` while the bar
 * rests, so a tab without page actions picked on the collapsed icons opens
 * the bar from those icons instead of changing shape on the way.
 */
const collapsesToIcons = ref(keepsIcons.value);

/** Where the collapsed bar rests, in px from the dock's left edge. */
const collapsedLeft = computed(() =>
  routeTab.value
    ? collapsedBarLeft(
        actionsBesideCollapsed.value,
        collapsesToIcons.value ? iconsWidth.value : COLLAPSED_ACTION_SIZE,
        narrowDockWidth.value,
      )
    : 0,
);

function adoptCollapsedForm() {
  if (!morph.resting) return;
  collapsesToIcons.value = keepsIcons.value;
  // A tab picked on the way may have left the pill's resting icon behind.
  if (geometry) geometry.standIn = undefined;
}

/** How far the bar gives way under a pill pushed past its ends, in px. */
const stretch = new Spring(STRETCH, STRETCH_REST);
let stretchOffset = 0;
let stretchReleasing = false;

/**
 * Held past the bar's ends, the pill tugs the bar along, ever more reluctantly;
 * let go, the bar springs back into shape.
 */
function onOverdrag(distance: number) {
  if (distance !== 0 && reducedMotion.value !== 'reduce') {
    stretchOffset = rubberBand(distance, STRETCH_LIMIT, SCROLL_EDGE_STIFFNESS);
    stretch.jump(stretchOffset);
    stretchReleasing = false;
    paint(progressNow());
    return;
  }
  if (stretchOffset === 0 && !stretchReleasing) return;
  stretch.retarget(0, performance.now());
  stretchReleasing = true;
  schedule();
}

let geometry: BarGeometry | null = null;
/**
 * How far from where it rests the collapsed bar is drawn, in px: where a page
 * action stands that the bar grows out of or collapses into.
 */
let carriedShift = 0;
/** The same, closing after the actions at the bar's start made it move over. */
const slide = new Spring(MORPH, SLIDE_REST);
let slideShift = 0;
let isSliding = false;
/** How far the actions at either end are drawn from the dock's, in px. */
const actionsShift: Record<DockSide, number> = { start: 0, end: 0 };
let frameId = 0;
/** Whether the morph has moved since it last came to rest. */
let isMorphing = false;
/** Where the fade of the tabs' labels starts this way round. */
let labelsFadeStart = LABELS_FADE.collapsing;

function progressNow() {
  return morph.sample(performance.now())[0];
}

/**
 * The morph into the tabs' icons covers a shorter way than the one into the
 * single button. It takes as long, but overshoots as many px, instead of
 * barely overshooting at all.
 */
function morphConfig(): SpringConfig {
  const toggle = toggleRef.value;
  if (!collapsesToIcons.value || !geometry || !toggle) return MORPH;
  return springMatchingOvershoot(
    MORPH,
    geometry.width - toggle.offsetWidth,
    geometry.width - geometry.collapsedWidth,
  );
}

/** What the bar collapses into: its icons, or the single button. */
function landingsNow() {
  const landing = collapsesToIcons.value ? iconsRef.value : toggleRef.value;
  if (!landing) return null;
  const parts = collapsesToIcons.value
    ? Array.from(landing.children)
    : [landing];
  return { landing, parts: parts as HTMLElement[] };
}

/** Hands the icons of both collapsed forms back to their hidden resting style. */
function resetFlights() {
  const icons = [
    toggleRef.value?.firstElementChild,
    ...Array.from(
      iconsRef.value?.children ?? [],
      (part) => part.firstElementChild,
    ),
  ];
  for (const icon of icons) {
    if (!(icon instanceof HTMLElement)) continue;
    icon.style.removeProperty('translate');
    icon.style.removeProperty('scale');
    icon.style.removeProperty('opacity');
    icon.style.removeProperty('filter');
  }
}

function measure() {
  const tabsEl = elementOf(tabsRef.value);
  const dock = dockRef.value;
  const landing = landingsNow()?.landing;
  // A tab picked on the way keeps the pill setting out from where it was.
  const standIn = morph.resting ? undefined : geometry?.standIn;
  resetFlights();
  // Written here instead of by the template, so everything read next counts
  // from where the collapsed bar rests now.
  for (const form of [iconsRef.value, toggleRef.value]) {
    if (form) form.style.left = px(collapsedLeft.value);
  }
  geometry =
    shownTab.value && tabsEl && dock && landing
      ? {
          left: tabsEl.offsetLeft,
          width: tabsEl.offsetWidth,
          height: tabsEl.offsetHeight,
          dockWidth: dock.clientWidth,
          collapsedLeft: collapsedLeft.value,
          collapsedWidth: landing.offsetWidth,
          collapsedHeight: landing.offsetHeight,
          standIn,
        }
      : null;
  // Sized once per form, so neither refraction map is resized during a morph.
  const wideLens = wideLensRef.value;
  if (geometry && wideLens) {
    wideLens.style.width = px(geometry.width);
    wideLens.style.height = px(geometry.height);
  }
  const lens = collapsedLensRef.value;
  if (geometry && lens) {
    lens.style.width = px(geometry.collapsedWidth);
    lens.style.height = px(geometry.collapsedHeight);
  }
  paint(progressNow());
}

function measureStandIn(tabsEl: HTMLElement): StandIn | null {
  const frame = barRef.value;
  const row = tabsEl.querySelector('[data-tabs-row]');
  if (!frame || !row || !geometry) return null;

  // Measure `row` relative to `tabsEl` with `tabsEl`'s own horizontal stretch
  // undone, so measuring mid-overdrag never bakes a stretch offset into `row.x`.
  const frameRect = frame.getBoundingClientRect();
  const frameScale = drawnScale(frame, frameRect);
  const tabsRect = tabsEl.getBoundingClientRect();
  const tabsScaleX = drawnScale(tabsEl, tabsRect);
  const rowRect = row.getBoundingClientRect();
  const rowOrigin: Point = {
    x: geometry.left + (rowRect.left - tabsRect.left) / tabsScaleX,
    y: (rowRect.top - frameRect.top) / frameScale,
  };

  if (collapsesToIcons.value) {
    const selected = tabs.value.findIndex((tab) => tab.id === activeTab.value);
    const icon = iconsRef.value?.children[selected];
    if (!icon) return null;
    const box = boxIn(frame, icon);
    const row = boxIn(frame, icon.parentElement!);
    return {
      row: rowOrigin,
      resting: { ...box, left: box.left - row.left },
    };
  }

  // Into the single button, the pill heads for a circle inside it, though it
  // has faded out before it gets there.
  const toggle = toggleRef.value;
  if (!toggle) return null;
  const box = boxIn(frame, toggle);
  return {
    row: rowOrigin,
    resting: {
      left: PILL_INSET,
      top: box.top + PILL_INSET,
      width: Math.max(0, box.width - PILL_INSET * 2),
      height: Math.max(0, box.height - PILL_INSET * 2),
    },
  };
}

/** How the bar's glass is drawn: what the stand-in pill has to follow. */
interface GlassFrame {
  left: number;
  right: number;
  /** A point of the bar, moving evenly, as the glass places it. */
  placeX: (x: number) => number;
  /** How much wider or narrower than moving evenly the pill is drawn. */
  pillScale: number;
}

/**
 * Draws the highlight pill stand-in while the bar is morphing (or collapsed
 * into its icons). Stretches in the same coordinate frame as the capsule so
 * overdragging mid-expand hands over to BaseTabs' own pill with zero snap.
 */
function paintStandIn(
  progress: number,
  tabsEl: HTMLElement,
  opacity: number,
  restingLeft: number,
  glass: GlassFrame,
) {
  const el = standInRef.value;
  if (!el || !geometry) return;
  geometry.standIn ??= measureStandIn(tabsEl);
  const standIn = geometry.standIn;
  paintFade(el, standIn ? opacity : 0);
  if (!standIn || opacity <= 0) return;

  const { resting, row } = standIn;
  const pill = tabsRef.value?.pillBox();
  const open = pill
    ? { ...pill, left: pill.left + row.x, top: pill.top + row.y }
    : { ...resting, left: resting.left + restingLeft };
  const rest = 1 - progress;
  const evenLeft = mix(resting.left + restingLeft, open.left, rest);
  const evenWidth = mix(resting.width, open.width, rest);
  const width = evenWidth * glass.pillScale;
  const left = clamp(
    glass.placeX(evenLeft + evenWidth / 2) - width / 2,
    glass.left + PILL_INSET,
    glass.right - PILL_INSET - width,
  );

  el.style.width = px(width);
  el.style.height = px(mix(resting.height, open.height, rest));
  el.style.translate = `${px(left)} ${px(mix(resting.top, open.top, rest))}`;
}

/**
 * Pairs each icon of the collapsed bar with its tab's icon in the full one:
 * every tab's where it keeps them all, otherwise the selected tab's.
 */
function measureFlights(tabsEl: HTMLElement) {
  const frame = barRef.value;
  const landings = landingsNow();
  if (!frame || !landings || !geometry) return [];
  const icons = Array.from(tabsEl.querySelectorAll('[data-tab] svg'));
  const selected = tabs.value.findIndex((tab) => tab.id === activeTab.value);
  const sources = collapsesToIcons.value
    ? icons
    : selected === -1
      ? []
      : icons.slice(selected, selected + 1);
  return flightsOf(frame, tabsEl, geometry.left, landings.parts, sources);
}

/**
 * Draws the bar `progress` of the way to collapsed. One glass surface shrinks
 * from the bar's box towards where the collapsed bar rests, clipping the tabs,
 * which fade and blur out early, while their icons travel with it into the
 * collapsed bar, each to its own place. The refraction map only fits one
 * size, so a map for each end crossfades instead of being repainted every
 * frame. Opacity and filters stay off anything around the glass layers: there
 * they would cut the glass off from the page behind.
 */
function paint(progress: number, clipShadows = true) {
  const actions = pageActions.dockTarget.value;
  const tabsEl = elementOf(tabsRef.value);
  const capsule = capsuleRef.value;
  if (!geometry || !tabsEl || !capsule) {
    placeActions(actions, null);
    if (clipShadows) clipActionShadows();
    return;
  }

  geometry.flights ??= measureFlights(tabsEl);
  const rest = 1 - progress;
  const isMorphActive = isMorphing || Math.abs(progress) > MORPH_REST;
  // Collapsing into its icons, the bar's tabs travel as those icons, labels
  // and all, and only hand back to the tabs themselves once the spring settles
  // at rest. Keeping `isCarried` true throughout `isMorphing` prevents a
  // single-frame handover flicker when the underdamped spring crosses 0 on
  // overshoot.
  const isCarried = collapsesToIcons.value && isMorphActive;

  // A pill pushed past the bar's ends presses that end out, and the bar
  // stretches after it from the other. Capsule, stand-in pill, carried icons,
  // and full tabs all share this exact stretch frame so overdragging mid-expand
  // reads as one cohesive object and hands over with zero snap.
  const restingLeft = geometry.collapsedLeft + slideShift;
  const evenLeft = mix(restingLeft + carriedShift, geometry.left, rest);
  const evenWidth = mix(geometry.collapsedWidth, geometry.width, rest);
  // The end draws in as early as the start, and by as much where it has the
  // way, so a bar resting in the middle never leaves it.
  const endWay =
    geometry.left + geometry.width - restingLeft - geometry.collapsedWidth;
  const drawnIn = drawInLeadAt(progress);
  const startLead = restingLeft * drawnIn;
  const endLead = Math.max(Math.min(restingLeft, endWay), 0) * drawnIn;
  const baseLeft = evenLeft + startLead;
  const baseWidth = evenWidth - startLead - endLead;
  const left = baseLeft + Math.min(stretchOffset, 0);
  const width = baseWidth + Math.abs(stretchOffset);
  const height =
    geometry.collapsedHeight +
    (geometry.height - geometry.collapsedHeight) * rest;
  const capsuleScale = baseWidth > 0 ? width / baseWidth : 1;
  const capsuleAnchor = baseLeft + (stretchOffset < 0 ? baseWidth : 0);
  const squeeze = evenWidth > 0 ? baseWidth / evenWidth : 1;
  /** A point of the bar, moving evenly, as its ends drawing in and the stretch place it. */
  const placeX = (x: number) => {
    const squeezed = baseLeft + (x - evenLeft) * squeeze;
    return capsuleAnchor + (squeezed - capsuleAnchor) * capsuleScale;
  };

  // Into the single button, the pill dissolves with the tabs it lies behind
  // and keeps its width meanwhile, as drawn in with the glass it would turn
  // into a sliver. BaseTabs' own pill stays hidden until handover.
  const standInOpacity = collapsesToIcons.value
    ? isCarried
      ? 1
      : 0
    : isMorphActive
      ? 1 - within(progress, 0, PILL_FADE_END)
      : 0;
  paintStandIn(progress, tabsEl, standInOpacity, restingLeft + carriedShift, {
    left,
    right: left + width,
    placeX,
    pillScale: collapsesToIcons.value ? squeeze * capsuleScale : capsuleScale,
  });
  if (isMorphActive) {
    tabsEl.style.setProperty('--tabs-pill-opacity', '0');
  } else {
    tabsEl.style.removeProperty('--tabs-pill-opacity');
  }

  const stretchScale = 1 + Math.abs(stretchOffset) / geometry.width;
  const anchor = stretchOffset < 0 ? geometry.width : 0;
  const tabsLeft = geometry.left;
  /** A point in the dock as it falls on the tabs, with their stretch undone. */
  const onTabs = (x: number) => anchor + (x - tabsLeft - anchor) / stretchScale;
  // The glass's edges, measured in from the full bar's tabs.
  const insetLeft = onTabs(left);
  const insetTop = geometry.height - height;
  const insetRight = geometry.width - onTabs(left + width);

  capsule.style.left = px(left);
  capsule.style.width = px(width);
  capsule.style.height = px(height);

  if (stretchOffset === 0) {
    tabsEl.style.removeProperty('scale');
  } else {
    tabsEl.style.transformOrigin = stretchOffset < 0 ? 'right' : 'left';
    tabsEl.style.scale = `${stretchScale} 1`;
  }

  tabsEl.style.clipPath = `inset(${px(insetTop)} ${px(insetRight)} 0 ${px(insetLeft)} round 9999px)`;
  paintFade(
    tabsEl,
    collapsesToIcons.value ? (isCarried ? 0 : 1) : 1 - within(progress, 0, 0.4),
  );
  const iconsRow = iconsRef.value;
  if (iconsRow && collapsesToIcons.value) {
    const clipLeft = left - geometry.collapsedLeft;
    iconsRow.style.clipPath = `inset(${px(geometry.collapsedHeight - height)} ${px(geometry.collapsedWidth - clipLeft - width)} 0 ${px(clipLeft)} round 9999px)`;
    const labelsGone = 1 - visibilityAt(progress, labelsFadeStart);
    iconsRow.style.setProperty('--tab-label-opacity', `${1 - labelsGone}`);
    if (labelsGone > 0 && labelsGone < 1) {
      iconsRow.style.setProperty('--tab-label-blur', fadeBlur(labelsGone));
    } else {
      iconsRow.style.removeProperty('--tab-label-blur');
    }
  } else {
    iconsRow?.style.removeProperty('clip-path');
    iconsRow?.style.removeProperty('--tab-label-blur');
  }

  const wideRefraction = elementOf(wideRefractionRef.value);
  if (wideRefraction) {
    if (progress === 0 && stretchOffset === 0) {
      wideRefraction.style.removeProperty('clip-path');
    } else {
      wideRefraction.style.clipPath = `inset(${px(insetTop)} ${px(geometry.width - width)} 0 0 round 9999px)`;
    }
    wideRefraction.style.opacity = `${1 - within(progress, 0, 0.5)}`;
  }
  const collapsedRefraction = elementOf(collapsedRefractionRef.value);
  if (collapsedRefraction) {
    collapsedRefraction.style.opacity = `${within(progress, 0.5, 1)}`;
  }

  const iconVisibility = collapsesToIcons.value
    ? isCarried
      ? 1
      : 0
    : within(progress, 0.2, 0.7);
  for (const { el, startX, endX, dy } of geometry.flights) {
    const evenX = mix(endX + slideShift + carriedShift, startX, rest);
    el.style.translate = `${px(placeX(evenX) - endX)} ${px(dy * rest)}`;
    if (stretchOffset === 0) el.style.removeProperty('scale');
    else el.style.scale = `${capsuleScale} 1`;
    paintFade(el, iconVisibility);
  }

  placeActions(actions, isInline.value ? null : geometry, progress);
  if (clipShadows) clipActionShadows();
}

/**
 * Above the bar's ends, the page actions come down into the collapsed bar's
 * row along a slight arc outwards, as if pressing the bar in from both sides
 * to make room. Beside the bar, or without one, they stay where the row puts
 * them.
 */
function placeActions(
  actions: HTMLElement | null,
  bar: BarGeometry | null,
  progress = 0,
) {
  if (!bar) {
    actionsShift.start = actionsShift.end = 0;
    actions?.style.removeProperty('translate');
    actions?.style.removeProperty('--start-actions-shift');
    actions?.style.removeProperty('--end-actions-shift');
    return;
  }

  const rest = 1 - progress;
  const arc = actionsArcAt(progress);
  actionsShift.end = (bar.left + bar.width - bar.dockWidth) * rest + arc;
  // Without a tab, all of them stand together at the end.
  actionsShift.start = routeTab.value
    ? bar.left * rest - arc
    : actionsShift.end;
  if (!actions) return;
  actions.style.translate = `0 ${px(-(bar.height + ACTIONS_GAP) * rest)}`;
  actions.style.setProperty('--start-actions-shift', px(actionsShift.start));
  actions.style.setProperty('--end-actions-shift', px(actionsShift.end));
}

const paintedShadowClips = new WeakMap<HTMLElement, string>();

/**
 * Cuts the bar's glass out of the page actions' shadows, so they sit beside
 * it on one plane instead of hovering over it. The clip goes on each action's
 * glass surface, which casts the shadow, and keeps all of the glass itself.
 * All geometry reads are batched before any style write to avoid layout thrashing.
 */
function clipActionShadows() {
  const actions = pageActions.dockTarget.value;
  if (!actions) return;
  const capsule = routeTab.value ? capsuleRef.value : null;
  const surfaces = actions.querySelectorAll<HTMLElement>(
    '[data-glass-surface]',
  );
  if (surfaces.length === 0) return;

  const capsuleRect = capsule?.getBoundingClientRect() ?? null;
  const updates: Array<[HTMLElement, string]> = [];

  for (const surface of surfaces) {
    let clip = '';
    if (capsuleRect) {
      const surfaceRect = surface.getBoundingClientRect();
      const width = surface.offsetWidth;
      const height = surface.offsetHeight;
      const scale = width > 0 ? surfaceRect.width / width : 1;
      clip =
        clipAroundCapsule(width, height, GLASS_SHADOW_REACH, {
          left: (capsuleRect.left - surfaceRect.left) / scale,
          top: (capsuleRect.top - surfaceRect.top) / scale,
          width: capsuleRect.width / scale,
          height: capsuleRect.height / scale,
        }) ?? '';
    }
    if (paintedShadowClips.get(surface) !== clip) {
      updates.push([surface, clip]);
    }
  }

  for (const [surface, clip] of updates) {
    paintedShadowClips.set(surface, clip);
    if (clip) surface.style.clipPath = clip;
    else surface.style.removeProperty('clip-path');
  }
}

/**
 * How far outwards the page actions swing at `progress`, in px: nothing at
 * either end, most a little before halfway down.
 */
function actionsArcAt(progress: number) {
  const along = clamp(progress, 0, 1) ** ACTIONS_ARC_SKEW;
  return ACTIONS_ARC * Math.sin(Math.PI * along);
}

/**
 * How far ahead of an even motion the bar's ends have drawn in at `progress`,
 * as a share of their way.
 */
function drawInLeadAt(progress: number) {
  const rest = 1 - clamp(progress, 0, 1);
  return rest - rest ** DRAW_IN_POWER;
}

function frame(now: number) {
  frameId = 0;
  const needsMorph =
    isMorphing || !morph.resting || stretchReleasing || isSliding;
  let moving = false;

  if (isSliding) [slideShift, isSliding] = slide.settle(now);

  if (stretchReleasing) {
    [stretchOffset, stretchReleasing] = stretch.settle(now);
  }
  if (needsMorph) {
    let progress: number;
    [progress, moving] = morph.settle(now);
    const settled = !moving && isMorphing;
    if (settled) isMorphing = false;
    paint(progress, false);
    if (settled) {
      settleCarriedAction();
      adoptCollapsedForm();
    }
    clipActionShadows();
  }
  if (moving || stretchReleasing || isSliding) schedule();
}

function schedule() {
  if (!frameId) frameId = requestAnimationFrame(frame);
}

watch(isCollapsed, (collapsed) => {
  const target = collapsed ? 1 : 0;
  const progress = progressNow();
  labelsFadeStart = fadeStartFrom(
    progress,
    labelsFadeStart,
    LABELS_FADE,
    collapsed,
  );
  if (reducedMotion.value === 'reduce') {
    morph.jump(target);
    paint(target);
    adoptCollapsedForm();
    return;
  }
  // Turning back mid-way keeps the momentum, so the motion bends round
  // instead of starting over.
  morph.retarget(target, performance.now(), morphConfig());
  isMorphing = true;
  schedule();
});

// Another tab's icon sits elsewhere in the bar. The pill keeps setting out
// from the icon it sat on while the bar is on its way.
watch(
  activeTab,
  () => {
    if (geometry) {
      geometry.flights = undefined;
      if (morph.resting) geometry.standIn = undefined;
    }
    paint(progressNow());
  },
  { flush: 'post' },
);

watch(keepsIcons, adoptCollapsedForm);
watch([shownTab, isInline, collapsesToIcons], measure, { flush: 'post' });

// Actions coming or going at the bar's start move the collapsed bar over. It
// glides there from wherever it is, unless it is open and nothing shows of it.
watch(
  collapsedLeft,
  (left, previous) => {
    const isOpen = morph.resting && morph.target === 0;
    if (!isOpen && reducedMotion.value !== 'reduce') {
      const now = performance.now();
      const [shift, speed] = slide.sample(now);
      slideShift = shift + previous - left;
      slide.launch(slideShift, speed, 0, now);
      isSliding = true;
      schedule();
    }
    measure();
  },
  { flush: 'post' },
);

useResizeObserver([dockRef, computed(() => elementOf(tabsRef.value))], measure);
// A page's actions arrive without resizing anything, but still need placing.
watch(hasActions, () => paint(progressNow()), { flush: 'post' });
const dockedActions = useDockedActionsMorph(pageActions.dockTarget, {
  sideOf: (button) =>
    routeTab.value && !isTrailingAction(button) ? 'start' : 'end',
  shiftAt: (side) => actionsShift[side],
  onChange: measureRow,
  onPaint: clipActionShadows,
});
// Once the bar has gone, nothing is left to keep the shadows off.
watch([routeTab, isBarLeaving], clipActionShadows, { flush: 'post' });

// ─── Morphing with a page action ─────────────────────────────────────────────

/*
 * Entering where a page's lone action stood, with no action taking its place,
 * the bar takes it over instead of sliding up: collapsed into one button where
 * the action was, it opens the way it does from its own single button. Leaving
 * for a page with a lone action and none before, it collapses into that action
 * the same way and hands over to it.
 */
const carriedAction = shallowRef<CarriedAction | null>(null);
const actionToShrinkInto = shallowRef<HeldAction | null>(null);
const carriedIconRef = useTemplateRef<HTMLElement>('carriedIcon');
const growsFromAction = computed(
  () => !!carriedAction.value && !hasActions.value,
);
const carriedIcon = computed(() =>
  growsFromAction.value
    ? carriedAction.value?.icon
    : actionToShrinkInto.value?.icon,
);

watch(
  [carriedIconRef, carriedIcon],
  ([holder, icon]) => {
    if (holder && icon) holder.replaceChildren(icon);
  },
  { flush: 'post' },
);

function dockedButtons() {
  return pageActions.dockTarget.value?.querySelectorAll('button') ?? [];
}

/** The page action docked on its own, if it is round like the single button. */
function loneDockedAction(): CarriedAction | null {
  const target = pageActions.dockTarget.value;
  const buttons = dockedButtons();
  const button = buttons.length === 1 ? buttons[0] : undefined;
  const icon = Array.from(button?.querySelectorAll('svg') ?? []).find(
    (svg) => !svg.closest('[data-glass]'),
  );
  if (
    !target ||
    !button ||
    !icon ||
    button.offsetWidth !== button.offsetHeight
  ) {
    return null;
  }
  // Where it is laid out, as the bar's morph may have moved it.
  const drawnLeft =
    button.getBoundingClientRect().left - target.getBoundingClientRect().left;
  return {
    button,
    left: drawnLeft - actionsShift[isTrailingAction(button) ? 'end' : 'start'],
    icon: icon.cloneNode(true),
  };
}

function startMorph(target: number) {
  morph.retarget(target, performance.now(), morphConfig());
  isMorphing = true;
  schedule();
}

/** Gives the page action back, and opens the bar again from where it got. */
function stopShrinking() {
  heldTab.value = null;
  const action = actionToShrinkInto.value;
  if (!action) return;
  action.reveal();
  actionToShrinkInto.value = null;
  startMorph(0);
}

// Synchronous, because the leaving page takes its actions with it before the
// bar renders.
watch(
  routeTab,
  (tab, previous) => {
    if (heldTab.value) {
      if (tab) stopShrinking();
      return;
    }
    const animates = reducedMotion.value !== 'reduce';
    if (!previous) {
      carriedAction.value = tab && animates ? loneDockedAction() : null;
    } else if (!tab) {
      carriedAction.value = null;
      // Held until the next page's actions show whether one fits.
      if (animates && dockedButtons().length === 0) heldTab.value = previous;
    }
  },
  { flush: 'sync' },
);

function growFromAction() {
  const action = carriedAction.value;
  const bar = barRef.value;
  if (!action) return;
  if (!growsFromAction.value || !bar) {
    carriedAction.value = null;
    return;
  }
  dockedActions.release(action.button);
  carriedShift = action.left - bar.offsetLeft - collapsedLeft.value;
  morph.jump(1);
  measure();
  startMorph(0);
}

function shrinkIntoAction() {
  if (!heldTab.value || actionToShrinkInto.value) return;
  const action = collapsesToIcons.value ? null : loneDockedAction();
  const bar = barRef.value;
  if (!action || !bar) {
    heldTab.value = null;
    return;
  }
  actionToShrinkInto.value = {
    ...action,
    reveal: dockedActions.holdBack(action.button),
  };
  carriedShift = action.left - bar.offsetLeft - collapsedLeft.value;
  startMorph(1);
}

watch(
  routeTab,
  () => {
    growFromAction();
    shrinkIntoAction();
  },
  { flush: 'post' },
);

/** Hands over to the page action the bar has collapsed into, if any. */
function settleCarriedAction() {
  const action = actionToShrinkInto.value;
  if (action) {
    action.reveal();
    // It leaves without its slide, while the action is still set.
    heldTab.value = null;
    return;
  }
  carriedShift = 0;
  carriedAction.value = null;
}

function onBarLeft() {
  isBarLeaving.value = false;
  if (!actionToShrinkInto.value) return;
  actionToShrinkInto.value = null;
  carriedShift = 0;
  morph.jump(0);
}

onMounted(measure);
onBeforeUnmount(() => {
  stopSwipe();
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
    v-show="!isKeyboardOpen && (shownTab || hasActions || isBarLeaving)"
    ref="nav"
    class="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-tab-bar) flex justify-center pt-2 pr-(--tab-bar-inset-right) pb-[max(--spacing(2),min(var(--tab-bar-margin),env(safe-area-inset-bottom)))] pl-(--tab-bar-inset-left) lg:hidden print:hidden"
  >
    <div
      ref="dock"
      class="relative flex w-full"
      :class="[
        'justify-center',
        { 'max-w-md': !isInline },
        { 'min-h-12 sm:min-h-10': hasActions },
      ]"
    >
      <Transition
        :css="!growsFromAction && !actionToShrinkInto"
        enter-active-class="transition-[translate,scale] duration-600 ease-(--ease-spring)"
        leave-active-class="transition-[translate,scale] duration-250 ease-[cubic-bezier(0.5,0,1,1)]"
        enter-from-class="translate-y-[calc(100%+--spacing(6))] scale-90"
        leave-to-class="translate-y-[calc(100%+--spacing(6))] scale-90"
        @before-leave="isBarLeaving = true"
        @after-leave="onBarLeft"
        @leave-cancelled="isBarLeaving = false"
      >
        <nav
          v-if="shownTab"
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
            <div ref="collapsedLens" class="absolute bottom-0 left-0">
              <BaseGlassRefraction ref="collapsedRefraction" />
            </div>
            <BaseGlass :refraction="false" />
          </div>

          <div
            ref="standIn"
            class="pointer-events-none absolute top-0 left-0 rounded-full bg-ghost-hover opacity-0"
            aria-hidden="true"
          ></div>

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
            @reselect="selectTab"
            @overdrag="onOverdrag"
          />

          <!-- Collapsed into its icons, with the full bar's room around the
               selected tab's pill: as tall as the page actions beside it. -->
          <div
            ref="icons"
            class="absolute bottom-0 left-0 flex h-12 rounded-full border border-transparent p-1"
            :class="
              isCollapsed && collapsesToIcons
                ? 'pointer-events-auto'
                : 'pointer-events-none'
            "
            :inert="!(isCollapsed && collapsesToIcons)"
            @pointerdown="onCollapsedPointerDown"
            @click.capture="onCollapsedClickCapture"
          >
            <button
              v-for="tab in tabs"
              :key="tab.id"
              type="button"
              class="relative h-full w-12 cursor-pointer touch-pan-y rounded-full text-on-ghost touch-target after:min-h-12 after:min-w-12"
              :aria-label="tab.label"
              :aria-current="tab.id === activeTab ? 'page' : undefined"
              @click="selectIcon(tab.id, $event)"
            >
              <span
                class="flex size-full items-center justify-center opacity-0"
              >
                <!-- Laid out like a tab of the full bar, label below, so it
                     can stand in for one while the bar opens. The label is
                     drawn as its own text shadow, blurred twice the filter
                     radius for the same look: a blur filter on it shows a
                     magenta line along its top edge in iOS Safari. -->
                <span class="relative flex">
                  <component
                    :is="tabIcon(tab.icon)"
                    :size="24"
                    :stroke-width="1.8"
                    aria-hidden="true"
                  />
                  <span
                    class="absolute top-full left-1/2 mt-0.5 -translate-x-1/2 text-2xs font-medium whitespace-nowrap text-transparent opacity-[var(--tab-label-opacity,0)] [text-shadow:0_0_calc(var(--tab-label-blur,0px)*2)_var(--color-on-ghost)]"
                    aria-hidden="true"
                    >{{ tab.label }}</span
                  >
                </span>
              </span>
            </button>
          </div>

          <!-- Collapsed into one button, as large as the page actions beside it -->
          <button
            ref="toggle"
            type="button"
            class="absolute bottom-0 left-0 size-12 cursor-pointer touch-pan-y rounded-full text-on-ghost hover-overlay touch-target after:min-h-12 after:min-w-12"
            :class="
              isCollapsed && !collapsesToIcons
                ? 'pointer-events-auto'
                : 'pointer-events-none'
            "
            :inert="!(isCollapsed && !collapsesToIcons)"
            :aria-label="t('shell.tab_bar.actions.expand')"
            @pointerdown="onCollapsedPointerDown"
            @click.capture="onCollapsedClickCapture"
            @click="expand"
          >
            <span class="flex size-full items-center justify-center opacity-0">
              <span
                v-if="carriedIcon"
                ref="carriedIcon"
                class="contents"
              ></span>
              <component
                :is="tabIcon(activeIcon)"
                v-else-if="activeIcon"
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
        class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-end gap-2"
        :class="{ 'before:order-1 before:grow': routeTab }"
      ></div>
    </div>
  </div>
</template>
