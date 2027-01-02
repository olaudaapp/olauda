import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import appPaths from '@/assets/appIcons.json';
import symbolPaths from '@/assets/sfSymbols.json';
import { sfSymbolOf } from '@/common/utils/nativeMenu';
import { tabIcon } from '@/common/utils/tabIcon';
import * as icons from './icons';

type IconName = keyof typeof icons;

// What the system draws for the app, which names its icons itself.
const native = import.meta.glob<string>(
  [
    '/src/shell/composables/useGroupTabs.ts',
    '/ios/App/App/{AppIntents.swift,Info.plist}',
    '/ios/App/Widgets/QuickActionsWidget.swift',
    '/android/app/src/main/res/drawable/{ic_shortcut_new,widget_action}_*.xml',
  ],
  { query: '?raw', import: 'default', eager: true },
);
const nativeFile = (name: string) => {
  const found = Object.keys(native).find((path) => path.endsWith(`/${name}`));
  if (!found) throw new Error(`No ${name}`);
  return native[found]!;
};

describe('the app’s own icons', () => {
  it.each([
    ['HomeIcon', 'home'],
    ['TaskIcon', 'tasks'],
    ['ScheduleIcon', 'schedule'],
    ['NoteIcon', 'notes'],
    ['SearchIcon', 'search'],
    ['SidebarIcon', 'sidebar'],
    ['CalendarAppIcon', 'calendarApp'],
    ['PrivateIcon', 'lock'],
  ] as const)('draw %s for the web and Android', async (name, path) => {
    const svg = await renderToString(
      h(icons[name], { size: 20, 'aria-label': 'Icon' }),
    );
    expect(svg).toContain(appPaths[path]);
    expect(svg).toContain('viewBox="0 0 20 20"');
    expect(svg).toContain('width="20"');
    expect(svg).toContain('aria-label="Icon"');
    expect(svg).not.toContain('aria-hidden');
  });

  it('keep one drawing for a tab, selected or not', () => {
    expect(tabIcon(icons.TaskIcon)).toBe(icons.TaskIcon);
  });
});

describe('on iOS', () => {
  let ios: Record<IconName, Component & { tabVariant?: Component }>;
  const symbolOf = (name: IconName) => sfSymbolOf(ios[name]);

  beforeAll(async () => {
    vi.stubEnv('MODE', 'ios');
    vi.resetModules();
    ios = await import('./icons');
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('every icon is the symbol Apple has for it', () => {
    const others = Object.keys(ios).filter(
      (name) => !symbolOf(name as IconName),
    );
    // Drawn in by the checkbox, line by line.
    expect(others).toEqual(['TickIcon']);
  });

  it('no symbol is kept that nothing shows', () => {
    const shown = Object.values(ios).flatMap((icon) => [
      sfSymbolOf(icon),
      sfSymbolOf(icon.tabVariant),
    ]);
    expect(
      Object.keys(symbolPaths).filter((name) => !shown.includes(name)),
    ).toEqual([]);
  });

  it.each([
    ['HomeIcon', 'house.tab.fill'],
    ['TaskIcon', 'checklist'],
    ['ScheduleIcon', 'calendar.tab.fill'],
    ['NoteIcon', 'book.pages.fill'],
  ] as const)('the tab bar draws %s as %s', (name, symbol) => {
    expect(sfSymbolOf(tabIcon(ios[name]))).toBe(symbol);
  });

  it.each(['HomeIcon', 'TaskIcon', 'ScheduleIcon', 'NoteIcon'] as const)(
    'the system’s tab bar has the symbol of %s',
    (name) => {
      const [, symbol] =
        new RegExp(`icon: ${name},[^]*?symbols: \\['([^']+)'`).exec(
          nativeFile('useGroupTabs.ts'),
        ) ?? [];
      expect(symbol).toBe(symbolOf(name));
    },
  );

  it.each([
    ['NewTaskIntent', 'TaskIcon'],
    ['NewNoteIntent', 'NoteIcon'],
    ['OpenTasksIntent', 'TaskIcon'],
    ['OpenScheduleIntent', 'ScheduleIcon'],
    ['OpenNotesIntent', 'NoteIcon'],
  ] as const)('Siri shows %s as the app does', (intent, name) => {
    const [, symbol] =
      new RegExp(`${intent}\\(\\),[^]*?systemImageName: "([^"]+)"`).exec(
        nativeFile('AppIntents.swift'),
      ) ?? [];
    expect(symbol).toBe(symbolOf(name));
  });

  it.each([
    ['new-task', 'TaskIcon'],
    ['new-note', 'NoteIcon'],
  ] as const)('%s has that icon on the Home Screen', (action, name) => {
    const [, symbol] =
      new RegExp(
        `<string>${action}</string>[^]*?IconSymbolName</key>\\s*<string>([^<]+)<`,
      ).exec(nativeFile('Info.plist')) ?? [];
    expect(symbol).toBe(symbolOf(name));

    const [, inWidget] =
      new RegExp(`path: "${action}"[^\\n]*symbols: \\["([^"]+)"`).exec(
        nativeFile('QuickActionsWidget.swift'),
      ) ?? [];
    expect(inWidget).toBe(symbolOf(name));
  });
});

describe('on Android', () => {
  it.each([
    ['ic_shortcut_new_task_glyph.xml', 'tasks'],
    ['ic_shortcut_new_note_glyph.xml', 'notes'],
    ['widget_action_task.xml', 'tasks'],
    ['widget_action_note.xml', 'notes'],
  ] as const)('%s has the app’s drawing (pnpm icons)', (file, path) => {
    expect(nativeFile(file)).toContain(appPaths[path]);
  });
});
