/**
 * Coordinates tooltips so passing the pointer over controls stays quiet (long
 * initial delay), while moving from one control to the next swaps their
 * tooltips at once.
 */
export const COLD_OPEN_DELAY_MS = 600;
export const WARM_WINDOW_MS = 400;
/**
 * How long a tooltip outlasts the pointer: long enough to cross the gap to the
 * next control, whose tooltip then takes its place instead of crossing its fade.
 */
export const LINGER_MS = 100;

let activeHide: (() => void) | null = null;
let warmUntil = 0;

function isTooltipWarm(now = Date.now()): boolean {
  return activeHide !== null || now < warmUntil;
}

export function tooltipOpenDelay(now = Date.now()): number {
  return isTooltipWarm(now) ? 0 : COLD_OPEN_DELAY_MS;
}

/** Hides the tooltip on screen, if any, and tells whether there was one to take over from. */
export function claimActiveTooltip(hide: () => void): boolean {
  const previous = activeHide;
  activeHide = hide;
  if (!previous || previous === hide) return false;
  previous();
  return true;
}

export function releaseActiveTooltip(hide: () => void, now = Date.now()): void {
  if (activeHide !== hide) return;
  activeHide = null;
  warmUntil = now + WARM_WINDOW_MS;
}

/** Ends the warm window after an explicit dismiss (press or Escape). */
export function coolDownTooltips(): void {
  warmUntil = 0;
}

/** Resets shared state between unit tests. */
export function resetTooltipGroup(): void {
  activeHide = null;
  warmUntil = 0;
}
