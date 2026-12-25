import { computed, type ComputedRef, type CSSProperties, type Ref } from 'vue';
import { clamp } from '@vueuse/core';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type Middleware,
} from '@floating-ui/vue';

/**
 * The point of the menu nearest its trigger's center, for the menu to grow out
 * of. Goes last, once the others have settled where the menu is.
 */
const growthOrigin: Middleware = {
  name: 'growthOrigin',
  fn: ({ x, y, rects: { reference, floating } }) => ({
    data: {
      x: clamp(reference.x + reference.width / 2 - x, 0, floating.width),
      y: clamp(reference.y + reference.height / 2 - y, 0, floating.height),
    },
  }),
};

/**
 * The styles that place a desktop `BaseMenu` at its trigger and keep it on
 * screen. Hidden until placed.
 */
export function useMenuPosition(
  triggerEl: Readonly<Ref<HTMLElement | null>>,
  menuEl: Readonly<Ref<HTMLElement | null>>,
): ComputedRef<CSSProperties> {
  const { floatingStyles, isPositioned, middlewareData } = useFloating(
    triggerEl,
    menuEl,
    {
      placement: 'bottom-start',
      whileElementsMounted: autoUpdate,
      transform: false,
      middleware: [offset(4), flip(), shift({ padding: 8 }), growthOrigin],
    },
  );

  return computed(() => {
    const { x = 0, y = 0 } = middlewareData.value.growthOrigin ?? {};
    return {
      ...floatingStyles.value,
      transformOrigin: `${x}px ${y}px`,
      opacity: isPositioned.value ? undefined : 0,
    };
  });
}
