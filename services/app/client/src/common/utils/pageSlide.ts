export type PageSlideDirection = 'forward' | 'backward';

export interface PageSlideClasses {
  enterActive: string;
  enterFrom: string;
  leaveActive: string;
  leaveTo: string;
}

const MOTION_CLASSES =
  'motion-safe:transition-[translate] duration-(--duration-page-push) ease-(--ease-settle)';

export interface PageSlideContext {
  isMobileViewport: boolean;
  isNative: boolean;
  /** The browser animated the navigation itself, as a swipe back. */
  isAnimatedBySystem: boolean;
}

/**
 * Whether a page-stack navigation should run a slide transition.
 *
 * Wider viewports swap pages immediately, and so does a navigation the browser
 * animated itself. On narrow screens, the web browser animates swipe-back
 * navigation, whether or not it says so, so only going deeper slides there;
 * the native apps animate both directions.
 */
export function shouldAnimatePageSlide(
  direction: PageSlideDirection | null,
  { isMobileViewport, isNative, isAnimatedBySystem }: PageSlideContext,
): boolean {
  if (!isMobileViewport || !direction || isAnimatedBySystem) return false;
  return direction === 'forward' || isNative;
}

/**
 * Transition classes for a page-stack slide: the upper page crosses the full
 * width over the lower one, which shifts aside inside an isolated stacking
 * context so its own layered elements stay behind.
 */
export function pageSlideClasses(
  direction: PageSlideDirection,
): PageSlideClasses {
  if (direction === 'forward') {
    return {
      enterActive: `z-(--z-base) bg-canvas ${MOTION_CLASSES}`,
      enterFrom: 'motion-safe:translate-x-full',
      // `absolute!` overrides a page root's own `relative` (e.g. a file-drop target).
      leaveActive: `absolute! inset-x-0 isolate ${MOTION_CLASSES}`,
      leaveTo: 'motion-safe:translate-x-(--page-push-shift)',
    };
  }
  return {
    enterActive: `isolate ${MOTION_CLASSES}`,
    enterFrom: 'motion-safe:translate-x-(--page-push-shift)',
    // Taken out of flex flow while leaving, a short page would otherwise expose
    // the returning page below it; keeping at least viewport height covers it.
    leaveActive: `absolute! inset-x-0 z-(--z-base) min-h-[calc(100dvh-var(--header-height))] bg-canvas ${MOTION_CLASSES}`,
    leaveTo: 'motion-safe:translate-x-full',
  };
}
