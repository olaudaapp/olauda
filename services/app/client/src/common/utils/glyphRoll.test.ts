import { describe, expect, it } from 'vitest';
import { GLYPH_IN_PLACE, GlyphRoll, type GlyphPose } from './glyphRoll';
import type { SpringConfig } from './spring';

const SPRING: SpringConfig = { response: 0.36, dampingRatio: 0.8 };
const BELOW: GlyphPose = { offset: 1, presence: 0 };
const ABOVE: GlyphPose = { offset: -1, presence: 0 };

/** Offsets per second around `time`. */
const speedAt = (roll: GlyphRoll, time: number) =>
  (roll.poseAt(time + 0.5).offset - roll.poseAt(time - 0.5).offset) * 1000;

describe('GlyphRoll', () => {
  it('rests where it was put', () => {
    const roll = new GlyphRoll(BELOW, SPRING);
    expect(roll.isResting(0)).toBe(true);
    expect(roll.poseAt(500)).toEqual(BELOW);
  });

  it('arrives once its timing is over', () => {
    const roll = new GlyphRoll(BELOW, SPRING);
    const { timing } = roll.headFor(GLYPH_IN_PLACE, SPRING, 100);
    expect(roll.isResting(100 + timing.duration - 1)).toBe(false);
    expect(roll.isResting(100 + timing.duration)).toBe(true);
    expect(roll.poseAt(100 + timing.duration)).toEqual(GLYPH_IN_PLACE);
  });

  it('waits where it is until a later start', () => {
    const roll = new GlyphRoll(BELOW, SPRING);
    roll.headFor(GLYPH_IN_PLACE, SPRING, 100);
    expect(roll.poseAt(50)).toEqual(BELOW);
  });

  it.each([
    ['further on', ABOVE],
    ['back', BELOW],
  ])('goes %s from where it is, at the speed it has', (_, target) => {
    const roll = new GlyphRoll(BELOW, SPRING);
    roll.headFor(GLYPH_IN_PLACE, SPRING, 0);
    const before = roll.poseAt(80);
    const speedBefore = speedAt(roll, 80);

    const { from } = roll.headFor(target, SPRING, 80);
    expect(from).toEqual(before);
    expect(speedAt(roll, 80.5)).toBeCloseTo(speedBefore, 0);
  });
});
