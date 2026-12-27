import { describe, expect, it } from 'vitest';
import { collapsedBarLeft } from './tabBarRow';

describe('collapsedBarLeft', () => {
  it('keeps the start where no action stands there', () => {
    expect(collapsedBarLeft({ start: 0, end: 48 }, 202, 342)).toBe(0);
    expect(collapsedBarLeft({ start: 0, end: 0 }, 202, 342)).toBe(0);
  });

  it('rests midway between the actions at both ends', () => {
    expect(collapsedBarLeft({ start: 48, end: 48 }, 202, 342)).toBe(70);
    // From 196 up to the action at 294, both with their gap.
    expect(collapsedBarLeft({ start: 188, end: 48 }, 48, 342)).toBe(217);
  });

  it('takes the end where only the start has actions', () => {
    expect(collapsedBarLeft({ start: 48, end: 0 }, 202, 342)).toBe(140);
  });

  it('never reaches under the actions at the start of a narrow row', () => {
    expect(collapsedBarLeft({ start: 188, end: 48 }, 48, 272)).toBe(196);
  });
});
