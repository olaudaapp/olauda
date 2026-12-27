import { describe, expect, it } from 'vitest';
import { nowLineMask } from './nowLine';

describe('now line', () => {
  it('runs through where nothing is in its way', () => {
    expect(nowLineMask(300, [])).toBeUndefined();
  });

  it('starts after content at its start and reaches the end', () => {
    expect(nowLineMask(300, [[16, 70]])).toBe(
      'linear-gradient(to right, transparent 0px, transparent 76px, black 96px)',
    );
  });

  it('fades out on both sides of content in its middle', () => {
    expect(nowLineMask(300, [[100, 200]])).toBe(
      'linear-gradient(to right, black 74px, transparent 94px, transparent 206px, black 226px)',
    );
  });

  it('ends at content near its end', () => {
    expect(
      nowLineMask(300, [
        [272, 292],
        [16, 70],
      ]),
    ).toBe(
      'linear-gradient(to right, transparent 0px, transparent 76px, black 96px, black 246px, transparent 266px, transparent 300px)',
    );
  });

  it('leaves out a stretch too short to read as a line', () => {
    expect(
      nowLineMask(300, [
        [16, 150],
        [180, 284],
      ]),
    ).toBe('linear-gradient(to right, transparent 0px, transparent 300px)');
  });
});
