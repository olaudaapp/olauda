import {
  computed,
  ref,
  type ComputedRef,
  type CSSProperties,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import { onClickOutside } from '@vueuse/core';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type Placement,
} from '@floating-ui/vue';
import { unscaledReference } from '@/common/utils/unscaledReference';

interface FloatingMenuOptions {
  placement?: MaybeRefOrGetter<Placement>;
  /** Distance in px between the trigger and the menu. */
  offset?: number;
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
  const { placement = 'bottom-start', offset: gap = 8 } = options;

  const isOpen = ref(false);
  const triggerRef = ref<HTMLElement | null>(null);
  const menuComponentRef = ref<MenuElements | null>(null);
  const menuRef = computed(() => menuComponentRef.value?.menuEl ?? null);
  const sheetRef = computed(() => menuComponentRef.value?.sheetEl ?? null);

  const triggerReference = computed(
    () => triggerRef.value && unscaledReference(triggerRef.value),
  );

  const { floatingStyles, isPositioned } = useFloating(
    triggerReference,
    menuRef,
    {
      strategy: 'fixed',
      placement,
      whileElementsMounted: autoUpdate,
      transform: false,
      middleware: [offset(gap), flip(), shift({ padding: 8 })],
    },
  );

  const menuStyles = computed<CSSProperties>(() => ({
    ...floatingStyles.value,
    opacity: isPositioned.value ? undefined : 0,
  }));

  const close = () => {
    isOpen.value = false;
  };

  const toggle = () => {
    isOpen.value = !isOpen.value;
  };

  onClickOutside(triggerRef, close, { ignore: [menuRef, sheetRef] });

  return { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close };
}
