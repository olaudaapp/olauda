import { describe, expect, it } from 'vitest';
import { fitsWeek } from './weekGrid';

describe('fitsWeek', () => {
  it('needs room for every day, however many a week has', () => {
    // A laptop beside the sidebar, less the page's gutters.
    const width = 706;
    expect(fitsWeek(width, 5)).toBe(true);
    expect(fitsWeek(width, 6)).toBe(false);
    expect(fitsWeek(1000, 7)).toBe(true);
  });

  it('shows a phone a single day unless the week has only one or two', () => {
    expect(fitsWeek(342, 5)).toBe(false);
    expect(fitsWeek(342, 2)).toBe(true);
  });
});
