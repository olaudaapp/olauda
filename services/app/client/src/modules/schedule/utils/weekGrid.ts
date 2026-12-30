/** The column of times and the gap before each day, as the grid lays them out. */
const TIMES_WIDTH_PX = 40;
const DAY_GAP_PX = 8;
/** Any narrower, most subjects show only their first letters. */
const MIN_DAY_WIDTH_PX = 112;

/** Whether each day of a week is wide enough to read, side by side in `width` px. */
export const fitsWeek = (width: number, dayCount: number): boolean =>
  width >= TIMES_WIDTH_PX + dayCount * (DAY_GAP_PX + MIN_DAY_WIDTH_PX);
