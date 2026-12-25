import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import { useMenuPosition } from './useMenuPosition';

/**
 * Places a `BaseMenu` at a point, such as where a context menu was opened,
 * and keeps it on screen. `anchor` is null while the menu is closed, so it
 * stops tracking its position. Hidden until placed.
 */
export function useAnchoredMenu(
  menu: Readonly<Ref<{ menuEl: HTMLElement | null } | null>>,
  anchor: MaybeRefOrGetter<MenuAnchor | null>,
  align: 'start' | 'end' = 'start',
) {
  const other = align === 'start' ? 'end' : 'start';
  const reference = computed(() => {
    const point = toValue(anchor);
    return (
      point && {
        getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0),
      }
    );
  });
  const menuEl = computed(() => menu.value?.menuEl ?? null);

  return useMenuPosition(reference, menuEl, {
    placement: `bottom-${align}`,
    fallbackPlacements: [`bottom-${other}`, `top-${align}`, `top-${other}`],
  });
}
