import { clamp } from '@/common/utils/clamp';
/**
 * A part of the tab bar shown while the bar is open, fully at morph progress 0
 * and gone from the progress its fade starts at. Opening, the fade starts
 * further up than collapsing, so it doesn't arrive late.
 */
export interface FadeWindow {
  collapsing: number;
  expanding: number;
}

/** How far a part is shown at `progress`, fading out from 0 to `start`. */
export function visibilityAt(progress: number, start: number) {
  return 1 - clamp(progress / start, 0, 1);
}

/**
 * Where the fade starts once the morph heads the other way at `progress`: the
 * window's own start, unless that would make the part jump from how far it is
 * shown now. Then the fade carries on from there instead.
 */
export function fadeStartFrom(
  progress: number,
  currentStart: number,
  window: FadeWindow,
  isCollapsing: boolean,
) {
  const start = isCollapsing ? window.collapsing : window.expanding;
  const visibility = visibilityAt(progress, currentStart);
  if (visibility >= 1) return start;
  if (visibility <= 0) return Math.min(start, progress);
  return progress / (1 - visibility);
}
