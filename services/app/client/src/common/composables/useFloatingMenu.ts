import {
  computed,
  ref,
  type ComputedRef,
  type CSSProperties,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import { onClickOutside } from '@vueuse/core';
import type { OffsetOptions, Placement } from '@floating-ui/vue';
import { useMenuPosition } from './useMenuPosition';

interface FloatingMenuOptions {
  placement?: MaybeRefOrGetter<Placement>;
  /** Distance in px between the trigger and the menu. */
  offset?: OffsetOptions;
}

/** What a `BaseMenu` instance exposes. */
interface MenuElements {
  menuEl?: HTMLElement | null;
  sheetEl?: HTMLElement | null;
}

interface FloatingMenu {
  isOpen: Ref<boolean>;
  /** Attach to the element the menu is anchored to. */
  triggerRef: Ref<HTMLElement | null>;
  /** Attach to the `BaseMenu` component instance. */
  menuComponentRef: Ref<MenuElements | null>;
  menuStyles: ComputedRef<CSSProperties>;
  toggle: () => void;
  close: () => void;
}

/**
 * Anchored menu wiring shared by the toolbar dropdowns: floating-ui positioning
 * plus the outside-click handler that dismisses it. `BaseMenu` handles Escape.
 */
export function useFloatingMenu(
  options: FloatingMenuOptions = {},
): FloatingMenu {
  const isOpen = ref(false);
  const triggerRef = ref<HTMLElement | null>(null);
  const menuComponentRef = ref<MenuElements | null>(null);
  const menuRef = computed(() => menuComponentRef.value?.menuEl ?? null);
  const sheetRef = computed(() => menuComponentRef.value?.sheetEl ?? null);

  const menuStyles = useMenuPosition(triggerRef, menuRef, {
    offset: 8,
    ...options,
  });

  const close = () => {
    isOpen.value = false;
  };

  const toggle = () => {
    isOpen.value = !isOpen.value;
  };

  onClickOutside(triggerRef, close, { ignore: [menuRef, sheetRef] });

  return { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close };
}
