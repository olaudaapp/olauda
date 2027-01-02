import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowRef,
  type InjectionKey,
  type ShallowRef,
} from 'vue';
import { useBackButton } from '@/common/composables/useBackButton';

/** AppHeader reduced to a back button and a title, as over an overlay. */
export interface HeaderOverlay {
  title: string;
  /** Left out where there is nothing to go back to. */
  back?: () => void;
  /** The page is as wide as the lesson grid, wider than the settings around it. */
  isWide?: boolean;
  /** Which of its steps a setup is at. */
  step?: { current: number; total: number };
}

type HeaderOverlayGetter = () => HeaderOverlay | undefined;

/** Everyone showing an overlay, the one in AppHeader last. */
const HEADER_OVERLAYS: InjectionKey<ShallowRef<HeaderOverlayGetter[]>> =
  Symbol('headerOverlays');

/** Lets the layout's pages take over its AppHeader. */
export function provideHeaderOverlay() {
  const overlays = shallowRef<HeaderOverlayGetter[]>([]);
  provide(HEADER_OVERLAYS, overlays);
  return computed(() =>
    overlays.value.map((overlay) => overlay()).findLast((shown) => !!shown),
  );
}

/**
 * Shows the page as an overlay in AppHeader for as long as it is mounted and
 * `overlay` returns one. A page opened over it takes the header over and gives
 * it back once closed.
 */
export function useHeaderOverlay(overlay: HeaderOverlayGetter) {
  const overlays = inject(HEADER_OVERLAYS);
  if (!overlays) {
    throw new Error('useHeaderOverlay needs a layout that provides AppHeader');
  }
  overlays.value = [...overlays.value, overlay];
  useBackButton(() => !!overlay()?.back);
  onScopeDispose(() => {
    overlays.value = overlays.value.filter((other) => other !== overlay);
  });

  return {
    /** Whether the header shows it, and not that of a page opened over this one. */
    isShown: computed(() => overlays.value.at(-1) === overlay),
  };
}
