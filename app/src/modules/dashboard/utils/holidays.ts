/**
 * First days of the Berlin school holidays. Once the last one has passed,
 * the countdown tagline stops showing until the next dates are added.
 */
const BERLIN_HOLIDAY_STARTS = [
  new Date('2026-01-31'), // Winterferien 2026
  new Date('2026-03-28'), // Osterferien
  new Date('2026-07-09'), // Sommerferien
  new Date('2026-10-17'), // Herbstferien
  new Date('2026-12-23'), // Weihnachtsferien
  new Date('2027-01-29'), // Winterferien 2027
  new Date('2027-03-20'), // Osterferien
  new Date('2027-07-01'), // Sommerferien
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days until the next Berlin school holidays, or null when none is known. */
export function daysUntilBerlinHolidays(now: Date): number | null {
  const next = BERLIN_HOLIDAY_STARTS.find(
    (start) => start.getTime() > now.getTime(),
  );
  return next ? Math.ceil((next.getTime() - now.getTime()) / DAY_MS) : null;
}
