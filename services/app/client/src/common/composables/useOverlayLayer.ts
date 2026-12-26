import {
  computed,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';

export interface OverlayLayerOptions {
  /** Closes the overlay. Escape calls it while the overlay is on top. */
  dismiss: () => void;
  /** The overlay's content, which takes focus when it opens. */
  element: () => HTMLElement | null | undefined;
  /** What inside the overlay takes focus, if not the overlay itself. */
  initialFocus?: () => HTMLElement | null | undefined;
  /**
   * Leaves focus where it is on open, for an overlay that opens as focus
   * passes by, like a submenu.
   */
  takesFocus?: boolean;
  /**
   * Keeps Tab inside the overlay while it is on top, as a modal dialog does,
   * and on the toasts, which show above it.
   * Menus leave it off: Tab moves on past them like past any other control.
   */
  trapFocus?: boolean;
  /**
   * Whether it takes over the page, as a dialog or a sheet does, rather than
   * floating over a part of it, like a menu beside its button. By default it
   * does.
   */
  coversPage?: () => boolean;
}

interface Layer extends OverlayLayerOptions {
  /** Where focus was before the overlay opened, and returns to after. */
  returnFocusTo: HTMLElement | null;
}

/** The overlays on screen, oldest first; Escape and Tab belong to the last. */
const layers: Layer[] = [];
/** `layers.length`, for what follows it reactively. */
const layerCount = ref(0);

export function hasOpenOverlay(): boolean {
  return layers.length > 0;
}

/** Whether an overlay is on screen, for chrome that steps aside meanwhile. */
export const isOverlayOpen = computed(() => layerCount.value > 0);

/** Whether an overlay on screen takes over the page (`coversPage`). */
export const isPageCovered = computed(
  () =>
    layerCount.value > 0 &&
    layers.some((layer) => layer.coversPage?.() ?? true),
);

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function tabbablesIn(element: HTMLElement): HTMLElement[] {
  return Array.from(element.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (candidate) =>
      candidate.getClientRects().length > 0 && !candidate.closest('[inert]'),
  );
}

/** Focus on the page under the overlays, not in a popover teleported out. */
function isOnPage(element: Element | null): boolean {
  return (
    !element ||
    element === document.body ||
    !!document.getElementById('app')?.contains(element)
  );
}

function wrapTab(event: KeyboardEvent, layer: Layer) {
  const element = layer.element();
  if (!element) return;
  const active = document.activeElement;
  const beside = document.querySelector<HTMLElement>('[data-beside-dialogs]');
  const isWithin = element.contains(active) || !!beside?.contains(active);
  // A popover of the overlay, such as a select's options, is teleported out
  // of it and keeps its own tab order.
  if (!isWithin && !isOnPage(active)) return;

  const areas = [element, beside].flatMap((area) => {
    const tabbables = area ? tabbablesIn(area) : [];
    return tabbables.length > 0 ? [tabbables] : [];
  });
  const tabbables = areas.flat();
  if (tabbables.length === 0) {
    event.preventDefault();
    element.focus({ preventScroll: true });
    return;
  }

  // The browser moves on by itself within an area; only the way out of one
  // leads somewhere else.
  const index = tabbables.indexOf(active as HTMLElement);
  const atEdge = event.shiftKey
    ? index === -1 || areas.some((area) => area[0] === active)
    : !isWithin || areas.some((area) => area.at(-1) === active);
  if (!atEdge) return;
  event.preventDefault();
  const next = event.shiftKey
    ? tabbables.at(index === -1 ? -1 : index - 1)
    : tabbables[(index + 1) % tabbables.length];
  next?.focus();
}

function onKeydown(event: KeyboardEvent) {
  const top = layers.at(-1);
  if (!top || event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    top.dismiss();
  } else if (event.key === 'Tab' && top.trapFocus) {
    wrapTab(event, top);
  }
}

/**
 * Closes the overlay on top, as Escape does, for a back gesture such as
 * Android's back button. `false` when none is open.
 */
export function dismissTopOverlay(): boolean {
  const top = layers.at(-1);
  if (!top) return false;
  top.dismiss();
  return true;
}

function focusInto(layer: Layer) {
  const element = layer.element();
  // Content that focuses a field of its own when it mounts keeps it.
  if (!element || element.contains(document.activeElement)) return;
  (layer.initialFocus?.() ?? element).focus({ preventScroll: true });
}

function returnFocus(layer: Layer, element: HTMLElement | null | undefined) {
  const active = document.activeElement;
  // Focus that already moved on, for example into a dialog opened from a
  // menu item, stays where it went.
  const focusLeftWithLayer =
    !active || active === document.body || !!element?.contains(active);
  if (focusLeftWithLayer && layer.returnFocusTo?.isConnected) {
    layer.returnFocusTo.focus({ preventScroll: true });
  }
}

/**
 * Stacks an overlay (dialog, sheet, menu) on the others while `open`, so
 * Escape closes only the one on top. It takes focus when it opens and gives
 * it back to where it came from when it closes.
 */
export function useOverlayLayer(
  open: MaybeRefOrGetter<boolean>,
  options: OverlayLayerOptions,
): void {
  let layer: Layer | null = null;

  function add() {
    const active = document.activeElement;
    const added: Layer = {
      ...options,
      returnFocusTo: active instanceof HTMLElement ? active : null,
    };
    layer = added;
    if (layers.length === 0) {
      document.addEventListener('keydown', onKeydown);
    }
    layers.push(added);
    layerCount.value = layers.length;
    if (added.takesFocus === false) return;
    // After the content mounted, so its own autofocus goes first, and after
    // the press that opened it: a menu opens on pointerdown, and the
    // mousedown that follows focuses its trigger.
    setTimeout(() => {
      if (!layers.includes(added)) return;
      const focused = document.activeElement;
      if (
        focused instanceof HTMLElement &&
        !added.element()?.contains(focused)
      ) {
        added.returnFocusTo = focused;
      }
      focusInto(added);
    });
  }

  function remove() {
    if (!layer) return;
    const removed = layer;
    layer = null;
    const element = removed.element();
    layers.splice(layers.indexOf(removed), 1);
    layerCount.value = layers.length;
    if (layers.length === 0) {
      document.removeEventListener('keydown', onKeydown);
    }
    returnFocus(removed, element);
  }

  watch(
    () => toValue(open),
    (isOpen) => {
      if (isOpen && !layer) add();
      else if (!isOpen) remove();
    },
    { immediate: true },
  );

  onScopeDispose(remove);
}
