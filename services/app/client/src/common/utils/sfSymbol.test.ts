import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import paths from '@/assets/sfSymbols.json';
import { symbol } from './sfSymbol';

/** How large a path of absolute commands is drawn in a box of `size`, with its stroke. */
function drawnSize(path: string, size: number) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [, command, rest = ''] of path.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const values = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    values.forEach((value, i) => {
      const isY = command === 'V' || (command !== 'H' && i % 2 === 1);
      (isY ? ys : xs).push(value);
    });
  }
  const length = (values: number[]) =>
    ((Math.max(...values) - Math.min(...values) + 2) * size) / 100;
  return { width: length(xs), height: length(ys) };
}

describe('an Apple symbol', () => {
  it('has the sizing and accessibility of Lucide’s icons', async () => {
    const svg = await renderToString(
      h(symbol('house.tab.fill'), {
        size: 20,
        class: 'tab',
        'aria-label': 'Home',
      }),
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="20"');
    expect(svg).toContain('height="20"');
    expect(svg).toContain('viewBox="0 0 100 100"');
    expect(svg).toContain('aria-label="Home"');
    expect(svg).not.toContain('aria-hidden');
    expect(svg).toMatch(/class="[^"]*\btab\b/);
    expect(svg).toContain(paths['house.tab.fill']);
    expect(svg).toContain('fill="currentColor"');
  });

  // Measured on an iPhone's own toolbar, whose 44pt buttons draw their symbols
  // at a font size of 22pt.
  it.each([
    ['xmark', 17, 17],
    ['arrow.uturn.backward', 20.3, 20],
    ['square.and.arrow.up', 19, 24.3],
    ['checkmark', 18.7, 18.3],
  ] as const)('draws %s as large as iOS does', (name, width, height) => {
    const size = drawnSize(paths[name], 22);
    expect(Math.abs(size.width - width)).toBeLessThan(0.5);
    expect(Math.abs(size.height - height)).toBeLessThan(0.5);
  });
});
