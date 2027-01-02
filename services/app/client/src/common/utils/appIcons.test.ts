import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import * as icons from '@lucide/vue';
import { Plus as LucidePlus } from 'lucide-original';
import paths from '@/assets/appIcons.json';
import { tabIcon } from './tabIcon';

describe('app icons', () => {
  it.each([
    ['Home', 'home'],
    ['House', 'home'],
    ['ListTodo', 'tasks'],
    ['CalendarDays', 'schedule'],
    ['NotebookText', 'notes'],
    ['NotebookPen', 'notes'],
    ['Search', 'search'],
    ['PanelLeft', 'sidebar'],
    ['Lock', 'lock'],
  ] as const)(
    'draws %s as the app’s own wherever it is imported',
    async (name, path) => {
      const svg = await renderToString(
        h(icons[name], { size: 20, 'aria-label': 'Icon' }),
      );
      expect(svg).toContain(paths[path]);
      expect(svg).toContain('viewBox="0 0 20 20"');
      expect(svg).toContain('width="20"');
      expect(svg).toContain('aria-label="Icon"');
      expect(svg).not.toContain('aria-hidden');
    },
  );

  it('keeps one drawing for a tab, selected or not', () => {
    expect(tabIcon(icons.ListTodo)).toBe(icons.ListTodo);
  });

  it('leaves every other icon to Lucide', () => {
    expect(icons.Plus).toBe(LucidePlus);
  });
});
