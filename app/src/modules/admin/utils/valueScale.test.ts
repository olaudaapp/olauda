import { describe, expect, it } from 'vitest';
import { valueScale } from './valueScale';

describe('valueScale', () => {
  it('rounds the top up to the finest round step that fits', () => {
    expect(valueScale(37, { maxSteps: 4 })).toEqual({
      top: 40,
      ticks: [0, 10, 20, 30, 40],
    });
    expect(valueScale(1_300_000, { maxSteps: 4 })).toEqual({
      top: 1_500_000,
      ticks: [0, 500_000, 1_000_000, 1_500_000],
    });
  });

  it('keeps fractional steps free of floating point drift', () => {
    expect(valueScale(0.3, { maxSteps: 3 }).ticks).toEqual([0, 0.1, 0.2, 0.3]);
    expect(valueScale(0.9, { maxSteps: 4 }).ticks).toEqual([
      0, 0.25, 0.5, 0.75, 1,
    ]);
  });

  it('steps by whole numbers for counts', () => {
    expect(valueScale(2, { maxSteps: 4, whole: true }).ticks).toEqual([
      0, 1, 2,
    ]);
    expect(valueScale(9, { maxSteps: 4, whole: true }).ticks).toEqual([
      0, 5, 10,
    ]);
  });

  it('divides a fixed top evenly', () => {
    expect(valueScale(37, { maxSteps: 4, top: 200 }).ticks).toEqual([
      0, 50, 100, 150, 200,
    ]);
    expect(valueScale(37, { maxSteps: 4, top: 300 }).ticks).toEqual([
      0, 100, 200, 300,
    ]);
  });

  it('falls back to a single interval when no round step divides a fixed top', () => {
    expect(valueScale(37, { maxSteps: 4, top: 700 })).toEqual({
      top: 700,
      ticks: [0, 700],
    });
  });

  it('has no ticks without anything to scale', () => {
    expect(valueScale(0, { maxSteps: 4 })).toEqual({ top: 0, ticks: [] });
  });
});
