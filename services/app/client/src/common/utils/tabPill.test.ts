import { describe, expect, it } from 'vitest';
import {
  landingIndex,
  overdragAt,
  pillEdges,
  pillMetrics,
  progressAlong,
  resist,
  valueAlong,
  type PillMetrics,
  type Span,
} from './tabPill';

/** Equal tabs side by side, each with a label of its own width in the middle. */
function rowOf(tabWidth: number, labelWidths: number[]): PillMetrics {
  const tabs = labelWidths.map((_, i): Span => [
    i * tabWidth,
    (i + 1) * tabWidth,
  ]);
  const labels = labelWidths.map((width, i): Span => {
    const center = (i + 0.5) * tabWidth;
    return [center - width / 2, center + width / 2];
  });
  const metrics = pillMetrics(tabs, labels, labelWidths.length * tabWidth, 36);
  if (!metrics) throw new Error('The labels overlap');
  return metrics;
}

describe('pillMetrics', () => {
  it('covers each tab where there is room', () => {
    const { lefts, rights, contentShifts } = rowOf(100, [40, 40, 40]);
    expect(lefts).toEqual([0, 100, 200]);
    expect(rights).toEqual([100, 200, 300]);
    expect(contentShifts).toEqual([0, 0, 0]);
  });

  it('reaches over onto the neighbours for a label too long for its tab', () => {
    const { lefts, rights } = rowOf(100, [30, 80, 30]);
    expect([lefts[1], rights[1]]).toEqual([90, 210]);
  });

  it('meets the wall at the ends, with the label centred in it', () => {
    const { lefts, rights, centers, contentShifts } = rowOf(100, [80, 30, 80]);
    expect([lefts[0], rights[0]]).toEqual([0, 120]);
    expect([lefts[2], rights[2]]).toEqual([180, 300]);
    expect(centers).toEqual([60, 150, 240]);
    expect(contentShifts).toEqual([10, 0, -10]);
  });

  it('gives up padding before it crowds the label beside it', () => {
    const { rights } = rowOf(60, [50, 50]);
    // The second label starts at 65.
    expect(rights[0]).toBe(59);
  });

  it('stays within a row of a fractional width', () => {
    const { rights } = rowOf(112.83, [40, 40, 40]);
    expect(rights[2]).toBeCloseTo(338.49);
  });

  it('has no place for the pill while labels lie on top of each other', () => {
    const tabs: Span[] = [
      [0, 10],
      [10, 20],
      [20, 30],
    ];
    const label: Span = [0, 30];
    expect(pillMetrics(tabs, [label, label, label], 30, 36)).toBeNull();
    expect(pillMetrics([], [], 30, 36)).toBeNull();
  });
});

describe('progressAlong and valueAlong', () => {
  const stops = [10, 30, 90];

  it('undo each other, past the ends too', () => {
    for (const x of [-20, 10, 25, 30, 60, 90, 120]) {
      expect(valueAlong(stops, progressAlong(stops, x))).toBeCloseTo(x);
    }
  });

  it('carry a pill in flight over to a reflowed row', () => {
    expect(valueAlong([0, 100, 200], progressAlong(stops, 60))).toBe(150);
  });
});

describe('pillEdges', () => {
  const metrics = rowOf(100, [40, 40, 40]);

  it('reshapes from one tab to the next', () => {
    const uneven = rowOf(100, [30, 80, 30]);
    const [left, right] = pillEdges(uneven, 100);
    expect([left, right]).toEqual([45, 155]);
  });

  it('is squeezed against the wall past an end, never below a circle', () => {
    expect(pillEdges(metrics, 45)).toEqual([0, 90]);
    expect(pillEdges(metrics, 255)).toEqual([210, 300]);
    expect(pillEdges(metrics, -500)).toEqual([0, 36]);
  });
});

describe('past the ends', () => {
  const metrics = rowOf(100, [40, 40, 40]);

  it('gives way ever more reluctantly', () => {
    expect(resist(metrics, 150)).toBe(150);
    const near = resist(metrics, 260) - 250;
    const far = resist(metrics, 350) - 250;
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThan(12);
  });

  it('reports how far, by side', () => {
    expect(overdragAt(metrics, 150)).toBe(0);
    expect(overdragAt(metrics, 40)).toBe(-10);
    expect(overdragAt(metrics, 262)).toBe(12);
  });
});

describe('landingIndex', () => {
  const metrics = rowOf(100, [40, 40, 40, 40]);

  it('lands on the nearest tab when let go at rest', () => {
    expect(landingIndex(metrics, 90, 0)).toBe(0);
    expect(landingIndex(metrics, 110, 0)).toBe(1);
  });

  it('is carried on by its momentum, by one tab at most', () => {
    expect(landingIndex(metrics, 60, 600)).toBe(1);
    expect(landingIndex(metrics, 60, 4000)).toBe(1);
    expect(landingIndex(metrics, 340, -4000)).toBe(2);
  });

  it('never leaves the row', () => {
    expect(landingIndex(metrics, 40, -4000)).toBe(0);
    expect(landingIndex(metrics, 360, 4000)).toBe(3);
  });
});
