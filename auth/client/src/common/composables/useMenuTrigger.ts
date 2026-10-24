import { toValue, type MaybeRefOrGetter } from 'vue';

export type MenuToggle = (event: MouseEvent) => void;

/**
 * Opens a menu on the press rather than the click, like a native menu, so the
 * mouse can drag on to an item and pick it by releasing there (BaseMenu does
 * the picking). A release on the trigger itself leaves the menu open for a
 * second click.
 *
 * Touch still opens on the tap: a finger pressing to scroll must not open
 * menus, and its pointer is captured by the element it went down on, so it
 * could never be released over an item anyway. Any press closes an open menu,
 * so the click that follows cannot reopen what BaseMenu's outside press
 * dismissed. Keyboard activation arrives as a click and toggles as before.
 *
 * Bind both handlers to the trigger; the click one may carry `.stop`.
 */
export function useMenuTrigger(
  isOpen: MaybeRefOrGetter<boolean>,
  toggle: MenuToggle,
) {
  let toggledOnPress = false;

  function onPointerDown(event: PointerEvent) {
    // Ctrl with the main button is a right click on macOS.
    const isMainPress = event.button === 0 && !event.ctrlKey;

    toggledOnPress =
      isMainPress && (event.pointerType === 'mouse' || toValue(isOpen));

    if (toggledOnPress) toggle(event);
  }

  function onClick(event: MouseEvent) {
    // The press already toggled. A keyboard click has no press (detail 0).
    if (toggledOnPress && event.detail > 0) {
      toggledOnPress = false;
      return;
    }

    toggle(event);
  }

  return {
    handlers: {
      pointerdown: onPointerDown,
      click: onClick,
    },
  };
}
