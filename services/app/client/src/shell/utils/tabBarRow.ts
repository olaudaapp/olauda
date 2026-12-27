import type { DockSide } from '@/shell/utils/dockedActions';

/** The gap between the bar and the page actions beside or above it, in px. */
export const ACTIONS_GAP = 8;

/** The width of the page actions at each end of the bar, in px; 0 without any. */
export type ActionWidths = Record<DockSide, number>;

/** What the actions at one end take of the bar's row, the gap to it included. */
export function roomFor(width: number) {
  return width > 0 ? width + ACTIONS_GAP : 0;
}

/**
 * Where a collapsed bar `barWidth` px wide rests in a row of `rowWidth` px, in
 * px from its left edge: midway between the actions at both ends, or at the
 * end they leave free.
 */
export function collapsedBarLeft(
  { start, end }: ActionWidths,
  barWidth: number,
  rowWidth: number,
) {
  if (start === 0) return 0;
  const from = roomFor(start);
  const spare = rowWidth - from - barWidth - roomFor(end);
  return Math.max(Math.round(from + (end > 0 ? spare / 2 : spare)), from);
}
