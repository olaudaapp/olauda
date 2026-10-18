import { describe, expect, it } from 'vitest';
import {
  pieArcs,
  pieLabels,
  pointOnCircle,
  rampShare,
  roundedPercents,
  sectorPath,
  type PieLabelGeometry,
} from './pieChart';

describe('pieArcs', () => {
  it('places each slice right after the one before', () => {
    expect(pieArcs([1, 3, 0, 4])).toEqual([
      { fraction: 0.125, start: 0 },
      { fraction: 0.375, start: 0.125 },
      { fraction: 0, start: 0.5 },
      { fraction: 0.5, start: 0.5 },
    ]);
  });

  it('leaves every slice empty when there is nothing to divide', () => {
    expect(pieArcs([0, 0])).toEqual([
      { fraction: 0, start: 0 },
      { fraction: 0, start: 0 },
    ]);
  });

  it('counts negative values as none', () => {
    expect(pieArcs([-2, 2])).toEqual([
      { fraction: 0, start: 0 },
      { fraction: 1, start: 0 },
    ]);
  });
});

describe('roundedPercents', () => {
  it('adds up to 100 where rounding each share would not', () => {
    expect(roundedPercents([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
  });

  it('gives the left-over points to the shares that lost the most', () => {
    expect(roundedPercents([0.444, 0.336, 0.22])).toEqual([44, 34, 22]);
    expect(roundedPercents([0.996, 0.004])).toEqual([100, 0]);
  });

  it('keeps every share at 0 without anything to divide', () => {
    expect(roundedPercents([0, 0])).toEqual([0, 0]);
  });
});

describe('rampShare', () => {
  it('spreads the slices over the whole ramp', () => {
    expect([0, 1, 2].map((i) => rampShare(i, 3))).toEqual([100, 50, 0]);
  });

  it('gives a lone slice the strongest colour', () => {
    expect(rampShare(0, 1)).toBe(100);
  });
});

describe('pointOnCircle', () => {
  it('goes clockwise from the top', () => {
    const right = pointOnCircle(10, 0.25);
    expect(right.x).toBeCloseTo(10);
    expect(right.y).toBeCloseTo(0);
    expect(pointOnCircle(10, 0).y).toBeCloseTo(-10);
  });
});

describe('sectorPath', () => {
  it('draws a slice from the centre', () => {
    expect(sectorPath(10, { start: 0, fraction: 0.25 })).toBe(
      'M 0 0 L 0.00 -10.00 A 10 10 0 0 1 10.00 0.00 Z',
    );
  });

  it('takes the long way round for more than half the circle', () => {
    expect(sectorPath(10, { start: 0, fraction: 0.75 })).toContain(
      'A 10 10 0 1 1',
    );
  });

  it('draws the whole circle as two halves', () => {
    expect(sectorPath(10, { start: 0, fraction: 1 })).toBe(
      'M 0.00 -10.00 A 10 10 0 0 1 0.00 10.00 A 10 10 0 0 1 0.00 -10.00 Z',
    );
  });
});

describe('pieLabels', () => {
  const geometry: PieLabelGeometry = {
    lineStart: 10,
    elbow: 20,
    arm: 30,
    lineHeight: 8,
    maxOffset: 24,
  };

  it('puts each label on the side of its slice', () => {
    const labels = pieLabels(
      [
        { start: 0, fraction: 0.5 },
        { start: 0.5, fraction: 0.5 },
      ],
      geometry,
    );
    expect(labels.map((label) => label.side)).toEqual(['right', 'left']);
    expect(labels[0]!.anchor).toEqual({ x: 30, y: expect.closeTo(0) });
    expect(labels[1]!.anchor.x).toBe(-30);
  });

  it('pushes labels that would overlap apart', () => {
    const labels = pieLabels(
      [
        { start: 0.24, fraction: 0.01 },
        { start: 0.25, fraction: 0.01 },
      ],
      geometry,
    );
    const [first, second] = labels.map((label) => label.anchor.y);
    expect(second! - first!).toBeCloseTo(8);
  });

  it('moves labels back up that were pushed past the bottom', () => {
    const labels = pieLabels(
      [
        { start: 0.4, fraction: 0.02 },
        { start: 0.42, fraction: 0.02 },
        { start: 0.44, fraction: 0.02 },
      ],
      geometry,
    );
    expect(labels.map((label) => label.anchor.y)).toEqual([8, 16, 24]);
  });

  it('bends the leader line onto the height of its label', () => {
    const [label] = pieLabels([{ start: 0, fraction: 0.25 }], geometry);
    const [start, bend, end] = label!.line;
    expect(Math.hypot(start.x, start.y)).toBeCloseTo(10);
    expect(bend.y).toBe(end.y);
    expect(end).toEqual(label!.anchor);
  });
});
