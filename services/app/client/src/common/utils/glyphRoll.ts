import { clamp } from './clamp';
import { Spring, springTiming, type SpringConfig } from './spring';

/** How a glyph stands against its place in the text. */
export interface GlyphPose {
  /** How far it is off its line, from -1 (gone above) to 1 (gone below). */
  offset: number;
  /** From 0, gone, to 1, fully there. */
  presence: number;
}

export const GLYPH_IN_PLACE: GlyphPose = { offset: 0, presence: 1 };

const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/**
 * Where a glyph is on its way in or out. Known at every instant without asking
 * the browser, so a glyph sent elsewhere halfway turns with the speed it has.
 */
export class GlyphRoll {
  private from: GlyphPose;
  private to: GlyphPose;
  private restsAt = 0;
  private readonly progress: Spring;

  constructor(pose: GlyphPose, spring: SpringConfig) {
    this.from = this.to = pose;
    this.progress = new Spring(spring);
  }

  isResting(time: number) {
    return time >= this.restsAt;
  }

  poseAt(time: number): GlyphPose {
    if (this.isResting(time)) return this.to;
    const [progress] = this.progress.sample(time);
    return {
      offset: mix(this.from.offset, this.to.offset, progress),
      presence: clamp(
        mix(this.from.presence, this.to.presence, progress),
        0,
        1,
      ),
    };
  }

  /** Sends the glyph off from wherever it is at `time`, and tells how to play it. */
  headFor(to: GlyphPose, spring: SpringConfig, time: number) {
    const from = this.poseAt(time);
    const velocity = this.isResting(time) ? 0 : this.progress.sample(time)[1];
    const speed = velocity * (this.to.offset - this.from.offset);
    const way = to.offset - from.offset;
    const share = way === 0 ? 0 : speed / way;

    this.from = from;
    this.to = to;
    this.progress.launch(0, share, 1, time, spring);
    const timing = springTiming(spring, share);
    this.restsAt = time + timing.duration;
    return { from, to, timing };
  }
}
