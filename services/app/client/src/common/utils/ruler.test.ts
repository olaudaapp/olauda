import { describe, expect, it } from 'vitest';
import { landingTick, rulerPaths, throwSpring, TICK_GAP } from './ruler';
import { Spring } from './spring';

const LAST = 72;

describe('landingTick', () => {
  it('leaves a slow drag on the tick it was aimed at', () => {
    expect(landingTick(17 * TICK_GAP, 0, LAST)).toBe(17);
    expect(landingTick(17.4 * TICK_GAP, 0, LAST)).toBe(17);
    expect(landingTick(17.4 * TICK_GAP, 0.1, LAST)).toBe(18);
  });

  it('takes a throw further the faster it was, onto a tall tick', () => {
    const throws = [0.3, 0.8, 1.5].map((speed) => landingTick(0, speed, LAST));
    expect(throws).toEqual([6, 18, 33]);
    expect(landingTick(40 * TICK_GAP, -0.8, LAST)).toBe(24);
  });

  it('never goes back against a throw', () => {
    const justPast = 6.1 * TICK_GAP;
    expect(landingTick(justPast, 0.2, LAST)).toBeGreaterThan(6);
    expect(landingTick(justPast, -0.2, LAST)).toBeLessThan(6);
  });

  it('stays on the ruler', () => {
    expect(landingTick(-20, -2, LAST)).toBe(0);
    expect(landingTick(70 * TICK_GAP, 3, LAST)).toBe(LAST);
  });
});

describe('throwSpring', () => {
  it('goes on at the speed of the throw and slows down without swinging', () => {
    const [distance, velocity] = [170, 1];
    const spring = new Spring(throwSpring(distance, velocity));
    spring.launch(0, velocity * 1000, distance, 0);

    expect(spring.sample(1)[0]).toBeCloseTo(velocity, 1);
    const way = Array.from({ length: 60 }, (_, i) => spring.sample(i * 16)[0]);
    expect(way).toEqual([...way].sort((a, b) => a - b));
    expect(Math.max(...way)).toBeLessThanOrEqual(distance);
  });
});

describe('rulerPaths', () => {
  const view = {
    offset: 6 * TICK_GAP,
    lastTick: LAST,
    before: 3 * TICK_GAP,
    after: 4 * TICK_GAP,
    crest: 7,
    spread: 20,
    grown: () => 1,
  };
  const placesIn = (path: string) =>
    [...path.matchAll(/M(-?[\d.]+)/g)].map(([, x]) => Number(x) / TICK_GAP);

  it('draws what is in view, apart from the tick under the needle', () => {
    const { passed, tall, short } = rulerPaths(view);
    expect(placesIn(passed)).toEqual([-3, -2, -1]);
    expect(placesIn(tall)).toEqual([3]);
    expect(placesIn(short)).toEqual([1, 2, 4]);
  });

  it('starts and ends with the ruler', () => {
    const start = rulerPaths({ ...view, offset: 0 });
    expect(start.passed).toBe('');
    const end = rulerPaths({ ...view, offset: LAST * TICK_GAP });
    expect(end.tall + end.short).toBe('');
  });
});
