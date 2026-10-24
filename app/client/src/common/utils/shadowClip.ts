/** Past the farthest a glass's shadow (`--shadow-menu`) reaches around it, in px. */
export const GLASS_SHADOW_REACH = 40;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

/** A capsule lying on its side in `box`, traced either way round. */
function capsulePath(box: Box, clockwise: boolean) {
  const radius = round(Math.min(box.width, box.height) / 2);
  const top = round(box.top);
  const bottom = round(box.top + box.height);
  const start = round(box.left + radius);
  const end = round(box.left + box.width - radius);
  const arc = `A ${radius} ${radius} 0 0 ${clockwise ? 1 : 0}`;
  return clockwise
    ? `M ${start} ${top} H ${end} ${arc} ${end} ${bottom} H ${start} ${arc} ${start} ${top} Z`
    : `M ${start} ${top} ${arc} ${start} ${bottom} H ${end} ${arc} ${end} ${top} Z`;
}

/**
 * A clip-path for a capsule-shaped element `width` by `height` px that keeps
 * everything up to `reach` px around it, its shadow included, except where
 * the capsule `hole`, in the element's own px, lies. The element itself is
 * kept whole even where the two overlap. Null when the hole is out of reach,
 * so the element needs no clip.
 */
export function clipAroundCapsule(
  width: number,
  height: number,
  reach: number,
  hole: Box,
): string | null {
  const isInReach =
    hole.left < width + reach &&
    hole.left + hole.width > -reach &&
    hole.top < height + reach &&
    hole.top + hole.height > -reach;
  if (!isInReach) return null;

  // Nonzero winding: the reach and the element run clockwise, the hole the
  // other way, so the hole cancels the reach but not the element.
  const near = round(-reach);
  const reachPath = `M ${near} ${near} H ${round(width + reach)} V ${round(height + reach)} H ${near} Z`;
  const holePath = capsulePath(hole, false);
  const elementPath = capsulePath({ left: 0, top: 0, width, height }, true);
  return `path(nonzero, "${reachPath} ${holePath} ${elementPath}")`;
}
