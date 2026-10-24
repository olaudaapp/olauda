import { describe, expect, it } from 'vitest';
import { clipAroundCapsule } from './shadowClip';

describe('clipAroundCapsule', () => {
  it('cuts the capsule out of the reach around the element, but not the element', () => {
    expect(
      clipAroundCapsule(48, 48, 40, {
        left: -210,
        top: 0,
        width: 202,
        height: 48,
      }),
    ).toBe(
      'path(nonzero, "M -40 -40 H 88 V 88 H -40 Z ' +
        'M -186 0 A 24 24 0 0 0 -186 48 H -32 A 24 24 0 0 0 -32 0 Z ' +
        'M 24 0 H 24 A 24 24 0 0 1 24 48 H 24 A 24 24 0 0 1 24 0 Z")',
    );
  });

  it('leaves an element alone when the capsule is out of reach', () => {
    expect(
      clipAroundCapsule(48, 48, 40, {
        left: -300,
        top: 0,
        width: 202,
        height: 48,
      }),
    ).toBeNull();
  });
});
