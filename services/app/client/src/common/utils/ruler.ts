import { clamp } from './clamp';
import type { SpringConfig } from './spring';

/** From one tick to the next, in px. Whole, so that ticks at rest are sharp. */
export const TICK_GAP = 8;

/** Every third tick is a taller one, where a throw or a tap comes to rest. */
export const TALL_EVERY = 3;

const SHORT = 6;
const TALL = 11;

/** What of a ruler is in view: `offset` px of it have passed the needle. */
export interface RulerView {
  offset: number;
  /** Its last tick; the first is 0. */
  lastTick: number;
  /** How far it is seen on both sides of the needle, in px. */
  before: number;
  after: number;
  /** How high the ticks rise around the needle, and how far around it. */
  crest: number;
  spread: number;
  /** How much of its height the tick this far from the needle has. */
  grown: (distance: number) => number;
}

/** Ticks duck under the needle as they pass it, so it always stands alone. */
const roomAt = (distance: number) => clamp((distance - 1.5) / 5, 0, 1);

/**
 * The ticks as one path for each of their colors, standing on the ruler's
 * bottom edge around a needle at 0. They rise towards the needle, so a wave
 * runs through them as the ruler moves.
 */
export function rulerPaths(view: RulerView) {
  const { offset, lastTick, before, after, crest, spread, grown } = view;
  const paths = { passed: '', tall: '', short: '' };
  const first = Math.max(0, Math.ceil((offset - before) / TICK_GAP));
  const last = Math.min(lastTick, Math.floor((offset + after) / TICK_GAP));

  for (let tick = first; tick <= last; tick++) {
    const x = tick * TICK_GAP - offset;
    const distance = Math.abs(x);
    const isTall = tick % TALL_EVERY === 0;
    const wave = crest * Math.exp(-((distance / spread) ** 2));
    const height =
      ((isTall ? TALL : SHORT) + wave) * roomAt(distance) * grown(distance);
    if (height < 0.5) continue;
    const kind = x < 0 ? 'passed' : isTall ? 'tall' : 'short';
    paths[kind] += `M${x.toFixed(2)} 0v${(-height).toFixed(2)}`;
  }
  return paths;
}

/** Faster than this, in px/ms, letting go is a throw. */
const THROW_VELOCITY = 0.2;
/** How long a throw keeps its speed's worth of way, in ms, and a slow drag. */
const THROW_MS = 170;
const DRIFT_MS = 20;

/**
 * Where a ruler let go of at `velocity` px/ms comes to rest. A slow drag was
 * aimed at a single tick; a throw is for getting far, so it lands on a tall one.
 */
export function landingTick(
  offset: number,
  velocity: number,
  lastTick: number,
) {
  if (Math.abs(velocity) < THROW_VELOCITY) {
    const tick = Math.round((offset + velocity * DRIFT_MS) / TICK_GAP);
    return clamp(tick, 0, lastTick);
  }
  const tallGap = TALL_EVERY * TICK_GAP;
  const here = offset / tallGap;
  const there = Math.round((offset + velocity * THROW_MS) / tallGap);
  // Never against the throw, however short it was.
  const tall =
    velocity > 0
      ? Math.max(there, Math.ceil(here))
      : Math.min(there, Math.floor(here));
  return clamp(tall * TALL_EVERY, 0, lastTick);
}

/**
 * The spring that carries a thrown ruler over `distance` px, starting out as
 * fast as it was let go of, in px/ms, so the hand-off never shows. It slows
 * down without swinging: the tick itself draws the ruler in at the end.
 */
export function throwSpring(distance: number, velocity: number): SpringConfig {
  const seconds = (2 * Math.PI * distance) / velocity / 1000;
  return { response: clamp(seconds, 0.4, 1.2), dampingRatio: 1 };
}
