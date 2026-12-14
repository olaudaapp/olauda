import { describe, expect, it } from 'vitest';
import { unscaleRect } from './unscaledReference';

describe('unscaleRect', () => {
  it('grows a shrunk box back around its center', () => {
    expect(
      unscaleRect({ x: 150, y: 62.5, width: 100, height: 25 }, 0.5),
    ).toEqual({ x: 100, y: 50, width: 200, height: 50 });
  });

  it('keeps a box drawn at its own size', () => {
    const rect = { x: 10, y: 20, width: 30, height: 40 };
    expect(unscaleRect(rect, 1)).toBe(rect);
  });

  it('keeps the box when the scale is none or degenerate', () => {
    const rect = { x: 10, y: 20, width: 30, height: 40 };
    expect(unscaleRect(rect, Number.NaN)).toBe(rect);
    expect(unscaleRect(rect, 0)).toBe(rect);
  });
});
