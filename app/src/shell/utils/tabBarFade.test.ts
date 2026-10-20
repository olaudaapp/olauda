import { describe, expect, it } from 'vitest';
import { fadeStartFrom, visibilityAt } from './tabBarFade';

const WINDOW = { collapsing: 0.4, expanding: 0.7 };

describe('fadeStartFrom', () => {
  it('uses the window from either end at rest', () => {
    expect(fadeStartFrom(0, WINDOW.expanding, WINDOW, true)).toBe(0.4);
    expect(fadeStartFrom(1, WINDOW.collapsing, WINDOW, false)).toBe(0.7);
  });

  it('starts showing at once when turning back from where the part is gone', () => {
    const start = fadeStartFrom(0.5, WINDOW.collapsing, WINDOW, false);
    expect(start).toBe(0.5);
    expect(visibilityAt(0.5, start)).toBe(0);
  });

  it('waits for the window when turning back from beyond it', () => {
    expect(fadeStartFrom(0.9, WINDOW.collapsing, WINDOW, false)).toBe(0.7);
  });

  it('carries on from a part caught mid-fade, without a jump', () => {
    for (const [progress, currentStart, isCollapsing] of [
      [0.5, 0.7, true],
      [0.2, 0.4, false],
    ] as const) {
      const before = visibilityAt(progress, currentStart);
      const start = fadeStartFrom(progress, currentStart, WINDOW, isCollapsing);
      expect(visibilityAt(progress, start)).toBeCloseTo(before);
    }
  });
});
