import { describe, expect, it } from 'vitest';
import { placeToasts, stackHeight, type ToastHeights } from './toastStack';

const oneLine: ToastHeights = { collapsed: 40, expanded: 40 };
const threeLines: ToastHeights = { collapsed: 40, expanded: 80 };

describe('placeToasts', () => {
  it('places nothing for an empty stack', () => {
    expect(placeToasts([], false)).toEqual([]);
    expect(placeToasts([], true)).toEqual([]);
  });

  it('shows a single toast in full, where the stack starts', () => {
    expect(placeToasts([oneLine], false)).toEqual([
      { y: 0, scale: 1, shade: 0, layer: 'exposed' },
    ]);
  });

  it('lets older toasts peek out below the newest, ever smaller and darker', () => {
    const [oldest, middle, newest] = placeToasts(
      [oneLine, oneLine, oneLine],
      false,
    );

    expect(newest).toEqual({ y: 0, scale: 1, shade: 0, layer: 'exposed' });
    expect(middle?.layer).toBe('covered');
    expect(oldest?.layer).toBe('covered');
    expect(middle?.y).toBeGreaterThan(0);
    expect(oldest?.y).toBeGreaterThan(middle?.y ?? 0);
    expect(oldest?.scale).toBeLessThan(middle?.scale ?? 0);
    expect(oldest?.shade).toBeGreaterThan(middle?.shade ?? 1);
  });

  it('hides a fourth toast right behind the third', () => {
    const [hidden, last] = placeToasts(
      [oneLine, oneLine, oneLine, oneLine, oneLine],
      false,
    );

    expect(hidden?.layer).toBe('hidden');
    expect(last?.layer).toBe('hidden');
    expect(hidden?.y).toBe(last?.y);
    expect(hidden?.scale).toBe(last?.scale);
  });

  it('lines an expanded stack up below the newest by the heights in between', () => {
    const [oldest, middle, newest] = placeToasts(
      [oneLine, threeLines, oneLine],
      true,
    );

    expect(newest).toEqual({ y: 0, scale: 1, shade: 0, layer: 'exposed' });
    expect(middle).toEqual({ y: 50, scale: 1, shade: 0, layer: 'exposed' });
    expect(oldest).toEqual({ y: 140, scale: 1, shade: 0, layer: 'exposed' });
  });

  it('exposes every toast of an expanded stack, however many', () => {
    const placements = placeToasts(Array(6).fill(oneLine), true);
    expect(placements.every(({ layer }) => layer === 'exposed')).toBe(true);
  });
});

describe('stackHeight', () => {
  const heightOf = (heights: ToastHeights[], isExpanded: boolean) =>
    stackHeight(heights, placeToasts(heights, isExpanded), isExpanded);

  it('is nothing for an empty stack', () => {
    expect(heightOf([], false)).toBe(0);
  });

  it('is the toast itself for a single one', () => {
    expect(heightOf([threeLines], false)).toBe(40);
    expect(heightOf([threeLines], true)).toBe(80);
  });

  it('reaches to the last toast that peeks out, not to the hidden ones', () => {
    const three = heightOf([oneLine, oneLine, oneLine], false);
    expect(three).toBeGreaterThan(40);
    expect(heightOf(Array(6).fill(oneLine), false)).toBe(three);
  });

  it('spans every toast and the gaps between them when expanded', () => {
    expect(heightOf([oneLine, threeLines, oneLine], true)).toBe(180);
  });
});
