/** Where a slice of a pie sits, as fractions of the whole circle. */
export interface PieArc {
  /** How much of the circle the slice covers, from 0 to 1. */
  fraction: number;
  /** How far round the circle the slice starts, from 0 to 1. */
  start: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Lays values out round a circle in the order given. Negative values count as
 * none; without any value above zero there is nothing to divide, and every
 * slice is empty.
 */
export function pieArcs(values: readonly number[]): PieArc[] {
  const counted = values.map((value) => Math.max(0, value));
  const total = counted.reduce((sum, value) => sum + value, 0);

  let start = 0;
  return counted.map((value) => {
    const fraction = total > 0 ? value / total : 0;
    const arc = { fraction, start };
    start += fraction;
    return arc;
  });
}

/**
 * Whole percentages that add up to exactly 100, by the largest remainder
 * method: each share is rounded down, and the points left over go to the
 * shares that lost the most. Without anything to divide, every share is 0.
 */
export function roundedPercents(fractions: readonly number[]): number[] {
  const exact = fractions.map((fraction) => fraction * 100);
  const percents = exact.map(Math.floor);
  const total = exact.reduce((sum, value) => sum + value, 0);
  const leftOver =
    Math.round(total) - percents.reduce((sum, value) => sum + value, 0);

  exact
    .map((value, index) => ({ index, remainder: value - percents[index]! }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, Math.max(0, leftOver))
    .forEach(({ index }) => percents[index]!++);
  return percents;
}

/**
 * How far along the ramp from the strongest to the softest colour the slice at
 * `index` of `count` sits, in percent of the strong end. The slices spread
 * evenly over the whole ramp, so few slices stay far apart.
 */
export function rampShare(index: number, count: number): number {
  return count > 1 ? 100 - (index / (count - 1)) * 100 : 100;
}

/** The point at `turn` of the way round a circle, clockwise from the top. */
export function pointOnCircle(radius: number, turn: number): Point {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

const formatPoint = ({ x, y }: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * An SVG path for a slice of a pie centred on the origin. An arc cannot start
 * and end in the same point, so a slice of the whole circle is two halves.
 */
export function sectorPath(radius: number, { start, fraction }: PieArc) {
  const arc = (to: Point, large: boolean) =>
    `A ${radius} ${radius} 0 ${large ? 1 : 0} 1 ${formatPoint(to)}`;

  if (fraction >= 1) {
    const top = pointOnCircle(radius, 0);
    const bottom = pointOnCircle(radius, 0.5);
    return `M ${formatPoint(top)} ${arc(bottom, false)} ${arc(top, false)} Z`;
  }
  const from = pointOnCircle(radius, start);
  const to = pointOnCircle(radius, start + fraction);
  return `M 0 0 L ${formatPoint(from)} ${arc(to, fraction > 0.5)} Z`;
}

export interface PieLabelGeometry {
  /** Where the leader line starts, a little clear of the slice. */
  lineStart: number;
  /** Where the leader line bends towards its label. */
  elbow: number;
  /** How far from the centre the label's line ends sideways. */
  arm: number;
  /** The least vertical distance between two labels on one side. */
  lineHeight: number;
  /** How far up and down from the centre labels may go. */
  maxOffset: number;
}

export interface PieLabel {
  side: 'left' | 'right';
  /** The leader line, from the slice to the label. */
  line: [Point, Point, Point];
  /** Where the label's text starts (right) or ends (left). */
  anchor: Point;
}

/**
 * Places a label for each arc outside the pie, beside the middle of its slice,
 * and joins them with leader lines. Labels on one side that would overlap are
 * pushed down, and back up where that took the lowest past `maxOffset`.
 */
export function pieLabels(
  arcs: readonly PieArc[],
  geometry: PieLabelGeometry,
): PieLabel[] {
  const { lineStart, elbow, arm, lineHeight, maxOffset } = geometry;
  const placed = arcs.map((arc) => {
    const middle = arc.start + arc.fraction / 2;
    const bend = pointOnCircle(elbow, middle);
    return {
      side: bend.x < 0 ? ('left' as const) : ('right' as const),
      start: pointOnCircle(lineStart, middle),
      bend,
      y: bend.y,
    };
  });

  for (const side of ['left', 'right'] as const) {
    const column = placed
      .filter((label) => label.side === side)
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < column.length; i++) {
      column[i]!.y = Math.max(column[i]!.y, column[i - 1]!.y + lineHeight);
    }
    const last = column.at(-1);
    if (last && last.y > maxOffset) {
      last.y = maxOffset;
      for (let i = column.length - 2; i >= 0; i--) {
        column[i]!.y = Math.min(column[i]!.y, column[i + 1]!.y - lineHeight);
      }
    }
  }

  return placed.map(({ side, start, bend, y }) => {
    const x = side === 'left' ? -arm : arm;
    const end = { x, y };
    return { side, line: [start, { x: bend.x, y }, end], anchor: end };
  });
}
