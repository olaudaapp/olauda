import { describe, expect, it } from 'vitest';
import { presenceSteps } from './presence';

describe('presenceSteps', () => {
  it('runs from where it starts to where it settles, never past it', () => {
    const { steps } = presenceSteps(0.25, 1);
    expect(steps[0]).toBe(0.25);
    expect(steps.at(-1)).toBe(1);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]!);
      expect(steps[i]).toBeLessThanOrEqual(1);
    }
  });

  it('leaves quicker than it appears', () => {
    const appearing = presenceSteps(0, 1);
    const leaving = presenceSteps(1, 0);
    expect(leaving.duration).toBeLessThan(appearing.duration);
    expect(leaving.steps.at(-1)).toBe(0);
  });

  it('takes no time when already there', () => {
    expect(presenceSteps(1, 1)).toEqual({ duration: 0, steps: [1] });
  });
});
