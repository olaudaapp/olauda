import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { ScanEye as LucideScanEye } from 'lucide-original';
import paths from '@/assets/sfSymbols.json';
import { Home, House, ScanEye } from './iosIcons';

describe('iOS icons', () => {
  it('keeps the SVG, sizing and accessibility of an icon across aliases', async () => {
    expect(Home).toBe(House);
    const svg = await renderToString(
      h(Home, { size: 20, class: 'tab', 'aria-label': 'Home' }),
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="20"');
    expect(svg).toContain('height="20"');
    expect(svg).toContain('viewBox="0 0 100 100"');
    expect(svg).toContain('aria-label="Home"');
    expect(svg).not.toContain('aria-hidden');
    expect(svg).toMatch(/class="[^"]*\btab\b/);
    expect(svg).toContain(paths.house);
    expect(svg).toContain('fill="currentColor"');
  });

  it('keeps the original component for an unmapped icon', () => {
    expect(ScanEye).toBe(LucideScanEye);
  });
});
