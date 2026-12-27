import {
  computed,
  type ComputedRef,
  type CSSProperties,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type Middleware,
  type OffsetOptions,
  type Placement,
  type ReferenceElement,
  type Strategy,
} from '@floating-ui/vue';
import { clamp } from '@/common/utils/clamp';

interface MenuPositionOptions {
  placement?: MaybeRefOrGetter<Placement>;
  /** Distance in px between the trigger and the menu. */
  offset?: OffsetOptions;
  strategy?: Strategy;
  /** Where else the menu may go without room; by default the opposite side. */
  fallbackPlacements?: Placement[];
}

/**
 * The point of the menu nearest its trigger's center, for the menu to grow out
 * of; of a trigger wider than the menu, such as a row, the end the menu hangs
 * from. Goes last, once the others have settled where the menu is.
 */
const growthOrigin: Middleware = {
  name: 'growthOrigin',
  fn: ({ x, y, placement, rects: { reference, floating } }) => {
    const isWideTrigger = reference.width > floating.width;
    let triggerX = reference.x + reference.width / 2;
    if (isWideTrigger && placement.endsWith('-start')) triggerX = reference.x;
    if (isWideTrigger && placement.endsWith('-end')) {
      triggerX = reference.x + reference.width;
    }
    return {
      data: {
        x: clamp(triggerX - x, 0, floating.width),
        y: clamp(reference.y + reference.height / 2 - y, 0, floating.height),
      },
    };
  },
};

/**
 * The styles that place a desktop `BaseMenu` or a tooltip at its trigger, an
 * element or a point, and keep it on screen. Hidden until placed.
 */
export function useMenuPosition(
  reference: Readonly<Ref<ReferenceElement | null>>,
  menuEl: Readonly<Ref<HTMLElement | null>>,
  {
    placement = 'bottom-start',
    offset: gap = 4,
    strategy = 'fixed',
    fallbackPlacements,
  }: MenuPositionOptions = {},
): ComputedRef<CSSProperties> {
  const { floatingStyles, isPositioned, middlewareData } = useFloating(
    reference,
    menuEl,
    {
      strategy,
      placement,
      whileElementsMounted: autoUpdate,
      transform: false,
      middleware: [
        offset(gap),
        flip({ fallbackPlacements }),
        shift({ padding: 8 }),
        growthOrigin,
      ],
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
