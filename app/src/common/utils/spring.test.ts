import { describe, expect, it } from 'vitest';
import { Spring, springMatchingOvershoot, type SpringConfig } from './spring';

/** How far past 1 a spring set off from rest at 0 swings. */
function overshootOf(config: SpringConfig) {
  const spring = new Spring(config, 0.0001);
  spring.launch(0, 0, 1, 0);
  let peak = 0;
  for (let time = 0; time <= 3000; time++) {
    peak = Math.max(peak, spring.sample(time)[0]);
  }
  return peak - 1;
}

describe('springMatchingOvershoot', () => {
  const base: SpringConfig = { response: 0.5, dampingRatio: 0.82 };

  it('swings past a shorter way by the same length, in the same time', () => {
    const matched = springMatchingOvershoot(base, 300, 150);
    expect(matched.response).toBe(base.response);
    expect(matched.dampingRatio).toBeLessThan(base.dampingRatio);
    expect(overshootOf(matched) * 150).toBeCloseTo(overshootOf(base) * 300, 2);
  });

  it('keeps the spring for the same distance', () => {
    const matched = springMatchingOvershoot(base, 200, 200);
    expect(matched.dampingRatio).toBeCloseTo(base.dampingRatio);
  });

  it('keeps a spring that never overshoots from starting to', () => {
    const critical = { response: 0.5, dampingRatio: 1 };
    expect(springMatchingOvershoot(critical, 300, 100)).toBe(critical);
  });

  it('stops short of a wobble on a way far shorter than the base', () => {
    expect(springMatchingOvershoot(base, 300, 1).dampingRatio).toBe(0.5);
  });

  it('falls back to the base without a way to cover', () => {
    expect(springMatchingOvershoot(base, 0, 100)).toBe(base);
    expect(springMatchingOvershoot(base, 300, 0)).toBe(base);
  });
});
