import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isoDate, parseIsoDate } from './isoDate';

describe('calendar days', () => {
  it('are named by their local date and read back from it', () => {
    expect(isoDate(new Date(2027, 0, 4, 23, 59))).toBe('2027-01-04');
    expect(parseIsoDate('2027-01-04')).toEqual(new Date(2027, 0, 4));
  });

  it('keep their time of day when moved', () => {
    expect(addDays(new Date(2026, 11, 31, 9, 30), 1)).toEqual(
      new Date(2027, 0, 1, 9, 30),
    );
  });

  it('are counted whatever the time of day, also across a daylight saving change', () => {
    const evening = new Date(2026, 9, 24, 23, 30);
    expect(daysBetween(evening, new Date(2026, 9, 24, 0, 1))).toBe(0);
    expect(daysBetween(evening, new Date(2026, 9, 26, 0, 1))).toBe(2);
    expect(daysBetween(new Date(2026, 9, 26), evening)).toBe(-2);
  });
});
