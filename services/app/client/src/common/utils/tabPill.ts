import { clamp } from '@/common/utils/clamp';
import { rubberBand, SCROLL_EDGE_STIFFNESS } from '@/common/utils/gesture';

/**
 * The room the pill leaves either side of a label, in px, reaching over onto
 * the neighbouring tabs where they sit closer than that. It matches a segmented
 * control's outer padding, so at the row's ends the pill meets the wall.
 */
const PILL_PADDING = 20;
/** The least the pill keeps clear of a neighbouring label, in px, giving up padding for it. */
const LABEL_CLEARANCE = 6;
/**
 * How far ahead a release's momentum is projected when picking the tab it
 * lands on, in seconds: the reach of UIScrollView's fast deceleration.
 */
const PROJECTION = 0.1;
/** The most the pill can be pushed past the first or last tab, in px. */
const OVERDRAG_LIMIT = 12;

/** A stretch of the row, in layout px from its start. */
export type Span = readonly [start: number, end: number];

/** Where the pill sits on each tab along the row, in layout px. */
export interface PillMetrics {
  lefts: number[];
  rights: number[];
  centers: number[];
  /** How far each tab's contents move from where layout puts them to sit centred in the pill. */
  contentShifts: number[];
  width: number;
  /** The row's height: the narrowest the pill is ever squeezed to. */
  height: number;
}

/**
 * Where the pill sits on every tab of a row, given the tabs and where layout
 * puts their contents. Null while the contents overlap.
 *
 * The pill covers its tab, and never less than the label with room either side:
 * tabs that sit close together or split the row evenly would otherwise cramp a
 * long label inside it. It is centred on the label, except at the row's ends,
 * where it meets the wall and the label moves over to stay centred in it.
 * Where the row is tight, the pill gives up padding before it crowds the
 * labels beside it.
 */
export function pillMetrics(
  tabs: readonly Span[],
  contents: readonly Span[],
  width: number,
  height: number,
): PillMetrics | null {
  const last = tabs.length - 1;
  if (last < 0) return null;

  const contentHalves = contents.map(([start, end]) => (end - start) / 2);
  const laidOut = contents.map(([start, end]) => (start + end) / 2);
  const centers = [...laidOut];
  const halves = tabs.map(() => 0);

  const contentLeft = (i: number) => centers[i]! - contentHalves[i]!;
  const contentRight = (i: number) => centers[i]! + contentHalves[i]!;

  /** Half the pill's width, with at most `room` to reach into on either side. */
  const pillHalf = (i: number, room: number) => {
    const [start, end] = tabs[i]!;
    const wanted = Math.max(
      contentHalves[i]! + PILL_PADDING,
      (end - start) / 2,
    );
    return Math.max(Math.min(wanted, room), contentHalves[i]!);
  };

  // The ends go first: their labels move, and their neighbours keep clear of
  // where they land.
  const [rowStart, firstEnd] = tabs[0]!;
  const firstLimit = last > 0 ? contentLeft(1) - LABEL_CLEARANCE : firstEnd;
  halves[0] = pillHalf(0, (firstLimit - rowStart) / 2);
  centers[0] = rowStart + halves[0];

  if (last > 0) {
    const rowEnd = tabs[last]![1];
    const lastLimit = contentRight(last - 1) + LABEL_CLEARANCE;
    halves[last] = pillHalf(last, (rowEnd - lastLimit) / 2);
    centers[last] = rowEnd - halves[last];
  }

  for (let i = 1; i < last; i++) {
    const room =
      Math.min(
        centers[i]! - contentRight(i - 1),
        contentLeft(i + 1) - centers[i]!,
      ) - LABEL_CLEARANCE;
    halves[i] = pillHalf(i, room);
  }

  if (centers.some((center, i) => i > 0 && center <= centers[i - 1]!)) {
    return null;
  }

  return {
    lefts: centers.map((center, i) => Math.max(center - halves[i]!, 0)),
    rights: centers.map((center, i) => Math.min(center + halves[i]!, width)),
    centers,
    contentShifts: centers.map((center, i) => center - laidOut[i]!),
    width,
    height,
  };
}

/**
 * How far along the ascending `stops` the value `x` lies, counted in stops:
 * 1.5 is halfway between the second and the third. Past either end the
 * nearest segment carries on.
 */
export function progressAlong(stops: readonly number[], x: number) {
  const last = stops.length - 1;
  if (last < 1) return 0;

  let index = 0;
  while (index < last - 1 && x >= stops[index + 1]!) index++;

  const from = stops[index]!;
  return index + (x - from) / (stops[index + 1]! - from);
}

/** The value `progress` stops along the ascending `stops`; undoes `progressAlong`. */
export function valueAlong(stops: readonly number[], progress: number) {
  const last = stops.length - 1;
  if (last < 1) return stops[0] ?? 0;

  const index = clamp(Math.floor(progress), 0, last - 1);
  const from = stops[index]!;
  return from + (stops[index + 1]! - from) * (progress - index);
}

/** Keeps a pill centre over the tabs, giving way ever more reluctantly past the ends. */
export function resist(metrics: PillMetrics, center: number) {
  const first = metrics.centers[0]!;
  const last = metrics.centers[metrics.centers.length - 1]!;

  if (center < first)
    return (
      first - rubberBand(first - center, OVERDRAG_LIMIT, SCROLL_EDGE_STIFFNESS)
    );
  if (center > last)
    return (
      last + rubberBand(center - last, OVERDRAG_LIMIT, SCROLL_EDGE_STIFFNESS)
    );
  return center;
}

/**
 * The pill's edges for a centre anywhere along the row. Between two tabs both
 * edges travel in step from one tab's edges to the other's, so the pill
 * reshapes continuously on its way. Pushed past the first or last tab, its
 * outer edge stays against the wall and the pill is squeezed instead.
 */
export function pillEdges(
  metrics: PillMetrics,
  center: number,
): [number, number] {
  const { lefts, rights, centers, height } = metrics;
  const last = centers.length - 1;
  const first = centers[0]!;
  const final = centers[last]!;

  if (center < first) {
    const left = lefts[0]!;
    const right = rights[0]!;
    const narrowest = Math.min(height, right - left);
    return [left, Math.max(right - 2 * (first - center), left + narrowest)];
  }

  if (center > final) {
    const left = lefts[last]!;
    const right = rights[last]!;
    const narrowest = Math.min(height, right - left);
    return [Math.min(left + 2 * (center - final), right - narrowest), right];
  }

  const progress = progressAlong(centers, center);
  return [valueAlong(lefts, progress), valueAlong(rights, progress)];
}

/**
 * The tab a released pill lands on: the one nearest to where its momentum
 * would carry it, but never more than one past the tab it was let go over.
 */
export function landingIndex(
  metrics: PillMetrics,
  center: number,
  speed: number,
) {
  const last = metrics.centers.length - 1;
  const here = nearestTab(metrics, center);
  const ahead = Math.round(
    progressAlong(metrics.centers, center + speed * PROJECTION),
  );

  return clamp(ahead, Math.max(here - 1, 0), Math.min(here + 1, last));
}

/** The tab whose centre is closest to a pill centre. */
export function nearestTab(metrics: PillMetrics, center: number) {
  return clamp(
    Math.round(progressAlong(metrics.centers, center)),
    0,
    metrics.centers.length - 1,
  );
}

/** How far a pill centre is past the first or last tab, negative at the start. */
export function overdragAt(metrics: PillMetrics, center: number) {
  const first = metrics.centers[0]!;
  const last = metrics.centers[metrics.centers.length - 1]!;
  if (center < first) return center - first;
  if (center > last) return center - last;
  return 0;
}

/** A length for inline CSS, rounded so it never serialises in exponent notation. */
export function px(value: number) {
  return `${Math.round(value * 100) / 100}px`;
}

const SOLID = 'linear-gradient(#000 0 0)';
const ROUND =
  'radial-gradient(closest-side, #000 calc(100% - 0.5px), transparent calc(100% + 0.5px))';

/**
 * A mask for everything outside the pill: the whole row, less the pill's two
 * round ends and the bar joining them. Masks leave hit testing alone, unlike a
 * clip, so every tab stays pressable.
 */
export function outsidePill(
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const radius = Math.min(width, height) / 2;
  const diameter = 2 * radius;
  const layer = (image: string, x: number, y: number, w: number, h: number) =>
    `${image} ${px(x)} ${px(y)} / ${px(w)} ${px(h)} no-repeat add`;

  const layers = [
    `${SOLID} 0 0 / 100% 100% no-repeat subtract`,
    layer(ROUND, left, top, diameter, diameter),
    layer(
      ROUND,
      left + width - diameter,
      top + height - diameter,
      diameter,
      diameter,
    ),
  ];

  const horizontalSpan = width - diameter;
  if (horizontalSpan > 0) {
    layers.push(layer(SOLID, left + radius, top, horizontalSpan, height));
  }
  const verticalSpan = height - diameter;
  if (verticalSpan > 0) {
    layers.push(layer(SOLID, left, top + radius, width, verticalSpan));
  }

  return layers.join(', ');
}
