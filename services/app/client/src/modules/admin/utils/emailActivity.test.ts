import { describe, expect, it } from 'vitest';
import { emailSeries, localMidnight } from './emailActivity';

describe('localMidnight', () => {
  it('starts the day at local midnight', () => {
    const date = new Date(localMidnight('2026-10-25') * 1000);
    expect([
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
    ]).toEqual([2026, 9, 25, 0, 0]);
  });
});

describe('emailSeries', () => {
  it('puts both counts of a day at the same instant, spanning first to last day', () => {
    const { start, end, series } = emailSeries([
      { day: '2026-10-10', sent: 4, undelivered: 1 },
      { day: '2026-10-11', sent: 0, undelivered: 0 },
      { day: '2026-10-12', sent: 5, undelivered: 2 },
    ]);

    const [sent, undelivered] = series.map(({ points }) => points);
    expect(start).toBe(localMidnight('2026-10-10'));
    expect(end).toBe(localMidnight('2026-10-12'));
    expect(sent?.map(({ value }) => value)).toEqual([4, 0, 5]);
    expect(undelivered?.map(({ value }) => value)).toEqual([1, 0, 2]);
    expect(undelivered?.map(({ timestamp }) => timestamp)).toEqual(
      sent?.map(({ timestamp }) => timestamp),
    );
  });
});
