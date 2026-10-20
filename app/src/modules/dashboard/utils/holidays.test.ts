import { describe, expect, it } from 'vitest';
import { daysUntilBerlinHolidays } from './holidays';

describe('daysUntilBerlinHolidays', () => {
  it('counts the days until the next holidays start', () => {
    expect(daysUntilBerlinHolidays(new Date('2026-10-20'))).toBe(64);
    expect(daysUntilBerlinHolidays(new Date('2026-12-22T12:00:00Z'))).toBe(1);
  });

  it('knows no holidays once the last listed ones have started', () => {
    expect(daysUntilBerlinHolidays(new Date('2027-07-01'))).toBeNull();
  });
});
