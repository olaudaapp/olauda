const MS_PER_DAY = 86_400_000;

/** A local calendar day as the API names it: YYYY-MM-DD. */
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Midnight of a YYYY-MM-DD date in local time. */
export function parseIsoDate(iso: string): Date {
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

const startOfDay = (date: Date) => new Date(date).setHours(0, 0, 0, 0);

/** Local calendar days from one date to another, whatever their time of day. */
export function daysBetween(from: Date, to: Date): number {
  // Rounded, as a daylight saving shift makes one day an hour short or long.
  return Math.round((startOfDay(to) - startOfDay(from)) / MS_PER_DAY);
}
