/**
 * Coordinates hover tooltips so passing the cursor over controls stays quiet
 * (long initial delay), while moving directly from one tooltip to the next
 * opens instantly without waiting again.
 */
export const COLD_OPEN_DELAY_MS = 600;
export const WARM_WINDOW_MS = 400;

let activeHide: (() => void) | null = null;
let warmUntil = 0;

export function isTooltipWarm(now = Date.now()): boolean {
  return activeHide !== null || now < warmUntil;
}

export function tooltipOpenDelay(now = Date.now()): number {
  return isTooltipWarm(now) ? 0 : COLD_OPEN_DELAY_MS;
}

export function claimActiveTooltip(hide: () => void): void {
  if (activeHide && activeHide !== hide) {
    const previous = activeHide;
    activeHide = null;
    previous();
  }
  activeHide = hide;
}

export function releaseActiveTooltip(hide: () => void, now = Date.now()): void {
  if (activeHide !== hide) return;
  activeHide = null;
  warmUntil = now + WARM_WINDOW_MS;
}

/** Ends the warm window after an explicit dismiss (click or Escape). */
export function coolDownTooltips(): void {
  warmUntil = 0;
}

/** Resets shared state between unit tests. */
export function resetTooltipGroup(): void {
  activeHide = null;
  warmUntil = 0;
}
