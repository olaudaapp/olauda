import { readonly, ref, type Ref } from 'vue';
import {
  createSharedComposable,
  useEventListener,
  useMediaQuery,
} from '@vueuse/core';
import { clientPlatform } from '@/api/platform';

/** Matches the Tailwind `md` breakpoint; the app treats anything narrower as mobile. */
const MOBILE_BREAKPOINT = 768;

/**
 * How much shorter than the layout viewport the visual viewport has to be for
 * the difference to be an on-screen keyboard: taller than any browser toolbar
 * sliding in, shorter than any phone keyboard.
 */
const KEYBOARD_MIN_HEIGHT = 150;

/** Beyond this the visual viewport is pinch-zoomed, and shrinks for that reason alone. */
const ZOOMED_SCALE = 1.01;

/** Matches the Tailwind `lg` breakpoint. */
const WIDE_BREAKPOINT = 1024;

/** Matches the Tailwind `xs` breakpoint; narrower screens are phones held upright. */
const PHONE_BREAKPOINT = 512;

/** Two panes need at least 320px each. */
export const useSplitView = createSharedComposable(() =>
  useMediaQuery('(width >= 640px)'),
);

// A media query reports only crossing the breakpoint, not every resize.
export const useIsMobileViewport = createSharedComposable(
  (): Readonly<Ref<boolean>> =>
    useMediaQuery(`(width < ${MOBILE_BREAKPOINT}px)`),
);

/** Whether the screen is at least {@link WIDE_BREAKPOINT} wide. */
export function useIsWideViewport(): Readonly<Ref<boolean>> {
  return useMediaQuery(`(width >= ${WIDE_BREAKPOINT}px)`);
}

/**
 * Whether the sidebar replaces the tab bar and the header's search and account
 * buttons: on every wide screen but in the iOS app, where an iPad has the
 * system's tab bar in the header instead. The `sidebar` variant in style.css
 * says the same.
 */
export function useIsSidebarViewport(): Readonly<Ref<boolean>> {
  return clientPlatform === 'ios' ? readonly(ref(false)) : useIsWideViewport();
}

/** Whether the screen is narrower than {@link PHONE_BREAKPOINT}. */
export function useIsPhoneViewport(): Readonly<Ref<boolean>> {
  return useMediaQuery(`(width < ${PHONE_BREAKPOINT}px)`);
}

/**
 * Whether an on-screen keyboard covers the bottom of the page. The keyboard
 * only shrinks the visual viewport, so fixed content anchored to the bottom
 * would sit behind it. Always false where the Visual Viewport API is missing.
 */
export const useIsOnScreenKeyboardOpen = createSharedComposable(
  (): Readonly<Ref<boolean>> => {
    const isOpen = ref(false);
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return readonly(isOpen);

    const update = () => {
      if (vv.scale > ZOOMED_SCALE) return;
      // The root's client height is the layout viewport, which the keyboard leaves alone.
      isOpen.value =
        document.documentElement.clientHeight - vv.height > KEYBOARD_MIN_HEIGHT;
    };

    useEventListener(vv, 'resize', update, { passive: true });
    update();

    return readonly(isOpen);
  },
);
