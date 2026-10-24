import { toValue, type MaybeRefOrGetter } from 'vue';
import { useEventListener } from '@vueuse/core';

/**
 * How far the mouse must travel from its press before a release can pick an
 * item, in px. Below the 4px a menu keeps from the point it opens at, so any
 * drag onto an item gets past it, while a menu that flips or shifts under a
 * resting pointer does not pick the item that lands there.
 */
const RELEASE_SLOP = 3;

const CAPTURE = { capture: true, passive: true } as const;

const ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';

interface Press {
  target: Node;
  x: number;
  y: number;
}

/**
 * The latest mouse press, shared by every menu. The press that opens a menu
 * comes before the menu exists, so no menu could record it for itself.
 */
let lastPress: Press | undefined;
let tracksPresses = false;

/** Main button for menus opened by a press, secondary for context menus. */
function isPickingButton(button: number) {
  return button === 0 || button === 2;
}

function recordPress(event: PointerEvent) {
  lastPress =
    event.pointerType === 'mouse' && isPickingButton(event.button)
      ? { target: event.target as Node, x: event.clientX, y: event.clientY }
      : undefined;
}

function trackPresses() {
  if (tracksPresses) return;
  tracksPresses = true;
  window.addEventListener('pointerdown', recordPress, CAPTURE);
}

/**
 * A press and release on different elements still ends in a click, dispatched
 * on their closest common ancestor right after the release. Once the item is
 * picked, that click must not reach a card or row the menu sits in. The
 * ancestor is found up front: picking the item may already have removed it.
 */
function swallowStrayClick(pressed: Node, released: Node) {
  let ancestor: Node | null = pressed;
  while (ancestor && !ancestor.contains(released)) {
    ancestor = ancestor.parentNode;
  }

  const swallow = (event: MouseEvent) => {
    if (event.target !== ancestor) return;

    event.preventDefault();
    event.stopPropagation();
  };

  window.addEventListener('click', swallow, { capture: true, once: true });
  // Browsers that skip that click leave nothing to wait for.
  setTimeout(() => {
    window.removeEventListener('click', swallow, { capture: true });
  });
}

/**
 * Press-drag-release: a mouse pressed outside an item, such as on the trigger
 * that opened the menu (see useMenuTrigger), and released over an item picks
 * it as a click would.
 *
 * `surface` is the open menu's `role="menu"` element, null while closed. Items
 * of a submenu nested inside it belong to that submenu, which picks them.
 */
export function useMenuDragRelease(
  surface: MaybeRefOrGetter<HTMLElement | null>,
) {
  trackPresses();

  function ownItemAt(target: EventTarget | null) {
    const menu = toValue(surface);
    if (!menu || !(target instanceof Element)) return null;

    const item = target.closest<HTMLElement>(ITEM_SELECTOR);

    return item?.closest('[role="menu"]') === menu ? item : null;
  }

  useEventListener(
    () => (toValue(surface) ? window : null),
    'pointerup',
    (event: PointerEvent) => {
      const press = lastPress;
      if (!press || !isPickingButton(event.button)) return;

      const item = ownItemAt(event.target);

      // Pressed and released on the same item: the browser clicks it itself.
      if (!item || item.contains(press.target)) return;

      const travel = Math.hypot(
        event.clientX - press.x,
        event.clientY - press.y,
      );
      if (travel <= RELEASE_SLOP) return;

      item.click();
      swallowStrayClick(press.target, item);
    },
    CAPTURE,
  );
}
