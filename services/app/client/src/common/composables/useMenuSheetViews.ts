import {
  computed,
  inject,
  nextTick,
  provide,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue';
import { useTimeoutFn } from '@vueuse/core';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { MENU_SHEET_KEY } from '@/common/utils/menuSheet';

const ROOT_VIEW = { id: 'root', label: '' };

/** Matches the transition of the views and their height. */
const VIEW_CHANGE_MS = 350;

/** Whether a menu's item shows in the sheet the menu is on a phone. */
export function useIsInMenuSheet(): ComputedRef<boolean> {
  const isMobile = useIsMobileViewport();
  const isInMenu = inject(MENU_SHEET_KEY, undefined) !== undefined;
  return computed(() => isMobile.value && isInMenu);
}

/**
 * The views a menu's sheet moves through on a phone: a submenu takes the place
 * of the items it was opened from, and the sheet grows or shrinks to it.
 */
export function useMenuSheetViews(
  isOpen: () => boolean,
  isMobile: Readonly<Ref<boolean>>,
) {
  const stack = ref([ROOT_VIEW]);
  const activeViewId = computed(() => stack.value.at(-1)!.id);
  const activeLabel = computed(() => stack.value.at(-1)!.label);
  const isAtRoot = computed(() => stack.value.length <= 1);
  const submenuTarget = ref<HTMLElement | null>(null);

  function pushView(id: string, label: string) {
    stack.value = [...stack.value, { id, label }];
  }
  function popView() {
    if (!isAtRoot.value) stack.value = stack.value.slice(0, -1);
  }

  provide(MENU_SHEET_KEY, { activeViewId, pushView, submenuTarget });

  const height = ref<number | 'auto'>('auto');
  const rootViewEl = ref<HTMLElement | null>(null);
  const subViewEl = ref<HTMLElement | null>(null);

  watch(activeViewId, async () => {
    if (!isMobile.value || !isOpen()) return;

    const container = rootViewEl.value?.parentElement;
    if (!container || !subViewEl.value) return;
    height.value = container.getBoundingClientRect().height;
    void container.offsetHeight;
    await nextTick();

    requestAnimationFrame(() => {
      const shown = isAtRoot.value ? rootViewEl.value : subViewEl.value;
      if (!shown) return;
      const shownHeight = shown.getBoundingClientRect().height;
      height.value = shownHeight;
      setTimeout(() => {
        if (height.value === shownHeight) height.value = 'auto';
      }, VIEW_CHANGE_MS);
    });
  });

  // Back to the root view once the sheet has closed; a reopen in the meantime
  // keeps the view it shows.
  const { start: resetAfterClose, stop: keepView } = useTimeoutFn(
    () => {
      stack.value = [ROOT_VIEW];
      height.value = 'auto';
    },
    300,
    { immediate: false },
  );
  watch(isOpen, (open) => {
    if (open) keepView();
    else if (isMobile.value) resetAfterClose();
  });

  function isInActiveView(el: HTMLElement): boolean {
    if (!isMobile.value) return true;
    const hiddenView = isAtRoot.value ? subViewEl.value : rootViewEl.value;
    return !hiddenView?.contains(el);
  }

  return {
    activeViewId,
    activeLabel,
    isAtRoot,
    popView,
    submenuTarget,
    rootViewEl,
    subViewEl,
    height,
    isInActiveView,
  };
}
