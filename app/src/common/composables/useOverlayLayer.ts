import { onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue';

export interface OverlayLayerOptions {
  /** Closes the overlay. Escape calls it while the overlay is on top. */
  dismiss: () => void;
}

type Layer = OverlayLayerOptions;

/** The overlays on screen, oldest first; Escape belongs to the last. */
const layers: Layer[] = [];

function onKeydown(event: KeyboardEvent) {
  const top = layers.at(-1);
  if (!top || event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    top.dismiss();
  }
}

/**
 * Stacks an overlay (dialog, sheet, menu) on the others while `open`, so
 * Escape closes only the one on top.
 */
export function useOverlayLayer(
  open: MaybeRefOrGetter<boolean>,
  options: OverlayLayerOptions,
): void {
  let layer: Layer | null = null;

  function add() {
    const added: Layer = { ...options };
    layer = added;
    if (layers.length === 0) {
      document.addEventListener('keydown', onKeydown);
    }
    layers.push(added);
  }

  function remove() {
    if (!layer) return;
    layers.splice(layers.indexOf(layer), 1);
    layer = null;
    if (layers.length === 0) {
      document.removeEventListener('keydown', onKeydown);
    }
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
