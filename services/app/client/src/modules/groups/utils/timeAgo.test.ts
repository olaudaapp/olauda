import { describe, expect, it } from 'vitest';
import { timeAgo, timeUntil } from './timeAgo';

const now = new Date('2026-06-15T12:00:00Z');
const ago = (ms: number) =>
  timeAgo(new Date(now.getTime() - ms), now, 'en', 'just now');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('timeAgo', () => {
  it('says just now under a minute', () => {
    expect(ago(30_000)).toBe('just now');
  });

  it('counts minutes and hours', () => {
    expect(ago(5 * MINUTE)).toBe('5 minutes ago');
    expect(ago(3 * HOUR)).toBe('3 hours ago');
  });

  it('names yesterday and counts days after', () => {
    expect(ago(DAY)).toBe('yesterday');
    expect(ago(4 * DAY)).toBe('4 days ago');
  });

  it('counts months and years', () => {
    expect(ago(65 * DAY)).toBe('2 months ago');
    expect(ago(800 * DAY)).toBe('2 years ago');
  });
});

describe('timeUntil', () => {
  const until = (ms: number) =>
    timeUntil(new Date(now.getTime() + ms), now, 'en');

  it('starts a week out at 7 days', () => {
    expect(until(7 * DAY - 2000)).toBe('in 7 days');
    expect(until(6 * DAY + 5 * HOUR)).toBe('in 6 days');
  });

  it('counts hours and minutes on the last day', () => {
    expect(until(23 * HOUR + 59 * MINUTE)).toBe('in 23 hours');
    expect(until(12 * MINUTE)).toBe('in 12 minutes');
    expect(until(0)).toBe('in 1 minute');
  });
});
