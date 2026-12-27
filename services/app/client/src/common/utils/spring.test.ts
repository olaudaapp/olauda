import { describe, expect, it } from 'vitest';
import {
  Spring,
  springMatchingOvershoot,
  springSteps,
  springTiming,
  type SpringConfig,
} from './spring';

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

describe('springSteps', () => {
  const config: SpringConfig = { response: 0.5, dampingRatio: 0.9 };
  const sampling = { restDistance: 0.002, stepMs: 16 };

  it('turns around without a jump, first carried on by its speed', () => {
    const spring = new Spring(config);
    spring.launch(0, 0, 1, 0);
    const [from, velocity] = spring.sample(150);
    const { steps } = springSteps(config, { from, to: 0, velocity }, sampling);
    expect(steps[0]).toBe(from);
    expect(steps[1]).toBeGreaterThan(from);
    expect(steps.at(-1)).toBe(0);
  });

  it('spaces its steps evenly over its duration', () => {
    const { duration, steps } = springSteps(
      config,
      { from: 1, to: 0 },
      sampling,
    );
    expect(duration).toBe((steps.length - 1) * sampling.stepMs);
  });
});

describe('springTiming', () => {
  const samplesOf = (easing: string) =>
    easing.slice('linear('.length, -1).split(', ').map(Number);

  it('goes all the way from start to end', () => {
    const samples = samplesOf(
      springTiming({ response: 0.4, dampingRatio: 0.8 }).easing,
    );
    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBe(1);
  });

  it('takes as long as the spring needs to settle', () => {
    const quick = springTiming({ response: 0.2, dampingRatio: 1 });
    const slow = springTiming({ response: 0.4, dampingRatio: 1 });
    expect(slow.duration / quick.duration).toBeCloseTo(2, 0);
  });

  it('first goes on the way it was moving', () => {
    const samples = samplesOf(
      springTiming({ response: 0.4, dampingRatio: 1 }, -10).easing,
    );
    expect(samples[1]).toBeLessThan(0);
    expect(samples.at(-1)).toBe(1);
  });
});
