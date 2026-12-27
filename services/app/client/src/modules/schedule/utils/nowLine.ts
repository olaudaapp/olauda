/** The room the line keeps to what it passes. */
const CLEARANCE_PX = 6;
/** Over how far it fades out towards it. */
const FADE_PX = 20;
/** Anything shorter reads as a stray stroke, so it is left out. */
const MIN_LENGTH_PX = 28;

export type Span = readonly [start: number, end: number];

/**
 * The line's mask image, which lets it fade out around `content`, given as
 * spans from the line's start. Undefined when nothing is in its way.
 */
export function nowLineMask(
  width: number,
  content: readonly Span[],
): string | undefined {
  if (content.length === 0) return undefined;

  const gaps: [number, number][] = [];
  for (const [start, end] of content.toSorted(([a], [b]) => a - b)) {
    const from = start - CLEARANCE_PX;
    const to = end + CLEARANCE_PX;
    const last = gaps.at(-1);
    if (last && from - last[1] < MIN_LENGTH_PX) last[1] = Math.max(last[1], to);
    else gaps.push([from < MIN_LENGTH_PX ? 0 : from, to]);
  }
  const lastGap = gaps.at(-1);
  if (lastGap && width - lastGap[1] < MIN_LENGTH_PX) lastGap[1] = width;

  const stops = gaps.flatMap(([from, to], index) => {
    const before = gaps[index - 1]?.[1];
    const after = gaps[index + 1]?.[0];
    const fadeOut =
      before === undefined ? FADE_PX : Math.min(FADE_PX, (from - before) / 2);
    const fadeIn =
      after === undefined ? FADE_PX : Math.min(FADE_PX, (after - to) / 2);
    return [
      ...(from > 0
        ? [`black ${from - fadeOut}px`, `transparent ${from}px`]
        : ['transparent 0px']),
      `transparent ${to}px`,
      ...(to < width ? [`black ${to + fadeIn}px`] : []),
    ];
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}
