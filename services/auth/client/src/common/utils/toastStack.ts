/** How long a toast takes to move, grow or fade, in ms. */
export const TOAST_TRANSITION_MS = 400;

/** How many toasts show while the stack is collapsed. */
const VISIBLE_TOASTS = 3;
/**
 * The space between the toasts of an expanded stack, and how far each toast
 * of a collapsed one sits below the toast in front of it, in px.
 */
const GAP = 10;
/** How much smaller each toast is drawn than the one in front of it. */
const SCALE_STEP = 0.05;
/** How much darker each toast is drawn than the one in front of it. */
const SHADE_STEP = 0.2;

export interface ToastHeights {
  /** With its message on one line, in px. */
  collapsed: number;
  /** With its whole message, in px. */
  expanded: number;
}

/**
 * How much of a toast shows: all of it, only its card behind the toast in
 * front, or nothing.
 */
export type ToastLayer = 'exposed' | 'covered' | 'hidden';

export interface ToastPlacement {
  /** How far below the top of the stack the toast sits, in px. */
  y: number;
  scale: number;
  /** How dark the toast is drawn, from 0 to 1. */
  shade: number;
  layer: ToastLayer;
}

/**
 * Where each toast of the stack goes, oldest first as `heights` lists them.
 * Collapsed, the newest covers the others, which peek out below it ever
 * smaller; expanded, they line up underneath it at full size.
 */
export function placeToasts(
  heights: readonly ToastHeights[],
  isExpanded: boolean,
): ToastPlacement[] {
  const placements: ToastPlacement[] = [];
  let y = 0;

  for (let depth = 0; depth < heights.length; depth++) {
    const toast = heights[heights.length - 1 - depth];
    if (!toast) continue;

    if (isExpanded) {
      placements.unshift({ y, scale: 1, shade: 0, layer: 'exposed' });
      y += toast.expanded + GAP;
      continue;
    }

    // A toast out of sight waits right behind the last one that shows.
    const step = Math.min(depth, VISIBLE_TOASTS);
    placements.unshift({
      y: step * GAP,
      scale: 1 - step * SCALE_STEP,
      shade: Math.min(1, depth * SHADE_STEP),
      layer:
        depth === 0 ? 'exposed' : depth < VISIBLE_TOASTS ? 'covered' : 'hidden',
    });
  }

  return placements;
}

/**
 * How far down the stack reaches, in px: the area a pointer may cross
 * without leaving the stack.
 */
export function stackHeight(
  heights: readonly ToastHeights[],
  placements: readonly ToastPlacement[],
  isExpanded: boolean,
): number {
  let bottom = 0;
  heights.forEach((toast, index) => {
    const placement = placements[index];
    if (!placement || placement.layer === 'hidden') return;
    const height = isExpanded ? toast.expanded : toast.collapsed;
    bottom = Math.max(bottom, placement.y + height * placement.scale);
  });
  return bottom;
}
