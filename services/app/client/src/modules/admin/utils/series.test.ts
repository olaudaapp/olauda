import { describe, expect, it } from 'vitest';
import { averageOf, peakOf, recentAverage, totalOf } from './series';

const points = (values: (number | null)[]) =>
  values.map((value, index) => ({ timestamp: index * 60, value }));

describe('averageOf and totalOf', () => {
  it('leave gaps out', () => {
    expect(averageOf([10, null, 20])).toBe(15);
    expect(totalOf([3, null, 0, 4])).toBe(7);
  });

  it('are null without a single measurement', () => {
    expect(averageOf([null, null])).toBeNull();
    expect(totalOf([])).toBeNull();
  });
});

describe('recentAverage', () => {
  it('covers only the end of the window', () => {
    expect(recentAverage(points([10, 10, 10, 90, 100]), 240, 60)).toBe(95);
  });

  it('is null once nothing was measured lately', () => {
    expect(recentAverage(points([10, 20, null, null]), 180, 60)).toBeNull();
  });
});

describe('peakOf', () => {
  it('is the highest value measured', () => {
    expect(peakOf(points([10, null, 95, 40]))).toBe(95);
    expect(peakOf(points([null]))).toBeNull();
  });
});
