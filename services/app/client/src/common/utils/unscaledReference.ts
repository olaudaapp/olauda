import type { VirtualElement } from '@floating-ui/vue';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box `rect` had before being scaled by `scale` around its center. */
export function unscaleRect(rect: Box, scale: number): Box {
  if (!Number.isFinite(scale) || scale <= 0 || scale === 1) return rect;

  const width = rect.width / scale;
  const height = rect.height / scale;
  return {
    x: rect.x - (width - rect.width) / 2,
    y: rect.y - (height - rect.height) / 2,
    width,
    height,
  };
}

/**
 * A floating-ui reference for `el` that leaves out the element's own `scale`.
 * Triggers shrink while pressed (`press:scale-*`) and menus open on the press,
 * so measuring the drawn box would size and place the menu against the shrunk
 * trigger and move it along as the trigger springs back. Scales of ancestors
 * still count. Assumes the default centered `transform-origin`.
 */
export function unscaledReference(el: HTMLElement): VirtualElement {
  return {
    contextElement: el,
    getBoundingClientRect() {
      const rect = el.getBoundingClientRect();
      // "none" parses as NaN; equal x and y scales serialise as one number.
      const scale = parseFloat(getComputedStyle(el).scale);
      const { x, y, width, height } = unscaleRect(rect, scale);
      return new DOMRect(x, y, width, height);
    },
  };
}
