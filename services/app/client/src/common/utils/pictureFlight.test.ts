import { describe, expect, it } from 'vitest';
import { placedAt } from './pictureFlight';

const square = (left: number, top: number, side: number) =>
  ({ left, top, width: side, height: side }) as DOMRect;

describe('placedAt', () => {
  it('draws the large picture centred on the small one, at its size', () => {
    expect(placedAt(square(24, 100, 96), square(100, 200, 384))).toBe(
      'translate(-220px, -244px) scale(0.25)',
    );
  });

  it('moves nothing that is already there', () => {
    const rest = square(100, 200, 384);
    expect(placedAt(rest, rest)).toBe('translate(0px, 0px) scale(1)');
  });
});
