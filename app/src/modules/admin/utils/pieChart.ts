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
  radius: number;
  /** How far the leader line reaches out of the pie, at the least. */
  lineLength: number;
  /** Room between the end of the line and its label. */
  gap: number;
  /** The height of a label. */
  labelHeight: number;
}

export interface PieLabel {
  /** The leader line, from the rim straight out along the slice's middle. */
  line: [Point, Point];
  /** Where the label is centred, just beyond the end of its line. */
  center: Point;
}

export interface PieLabelLayout {
  labels: PieLabel[];
  /** How far the pie and its labels reach from the centre, sideways and up or down. */
  halfWidth: number;
  halfHeight: number;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** A label can only move outwards one step at a time; beyond this many, it may overlap. */
const MAX_LABEL_STEPS = 8;

/**
 * Places a label of the given width outside the pie for each arc, on the line
 * from the centre through the middle of its slice, so every leader line points
 * at the centre. A label that would overlap one placed before it moves further
 * out along that line, one label height at a time.
 */
export function pieLabels(
  arcs: readonly { arc: PieArc; width: number }[],
  geometry: PieLabelGeometry,
): PieLabelLayout {
  const { radius, lineLength, gap, labelHeight } = geometry;
  const boxes: Box[] = [];
  let halfWidth = radius;
  let halfHeight = radius;

  const labels = arcs.map(({ arc, width }): PieLabel => {
    const middle = arc.start + arc.fraction / 2;
    const direction = pointOnCircle(1, middle);
    const placeAt = (reach: number) => {
      const end = pointOnCircle(reach, middle);
      // Moving the label's centre by half its size along the line's direction
      // keeps its edge facing the pie at the same distance from the line's end.
      const center = {
        x: end.x + direction.x * (width / 2 + gap),
        y: end.y + direction.y * (labelHeight / 2 + gap),
      };
      const box = {
        left: center.x - width / 2,
        right: center.x + width / 2,
        top: center.y - labelHeight / 2,
        bottom: center.y + labelHeight / 2,
      };
      return { end, center, box };
    };

    let placed = placeAt(radius + lineLength);
    for (
      let step = 1;
      step <= MAX_LABEL_STEPS && boxes.some((b) => overlaps(b, placed.box));
      step++
    ) {
      placed = placeAt(radius + lineLength + step * labelHeight);
    }

    const { end, center, box } = placed;
    boxes.push(box);
    halfWidth = Math.max(halfWidth, -box.left, box.right);
    halfHeight = Math.max(halfHeight, -box.top, box.bottom);
    return { line: [pointOnCircle(radius, middle), end], center };
  });

  return { labels, halfWidth, halfHeight };
}
