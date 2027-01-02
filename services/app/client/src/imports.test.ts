// Holds imports to the layers and modules that AGENTS.md describes.
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(
  ['/src/**/*.{ts,vue}', '!/src/**/*.test.ts', '!/src/**/*.d.ts'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

/** Modules that import each other. A pair leaves once one side stops, and none may join. */
const KNOWN_PAIRS = [
  'account ↔ auth',
  'account ↔ groups',
  'account ↔ home',
  'account ↔ schedule',
  'account ↔ tasks',
  'announcements ↔ groups',
  'auth ↔ groups',
  'courses ↔ groups',
  'courses ↔ schedule',
  'groups ↔ notes',
  'groups ↔ schedule',
  'groups ↔ tasks',
  'home ↔ recap',
  'home ↔ schedule',
  'notes ↔ schedule',
  'notes ↔ shares',
  'notes ↔ tasks',
  'recap ↔ schedule',
  'recap ↔ tasks',
  'schedule ↔ tasks',
  'shares ↔ tasks',
];

interface Import {
  file: string;
  /** Such as `modules/tasks/types`. */
  target: string;
}

const imports: Import[] = Object.entries(sources).flatMap(([path, source]) =>
  [...source.matchAll(/(?:from|import\(|import)\s*'@\/([^']+)'/g)].map(
    ([, target = '']) => ({ file: path.replace('/src/', ''), target }),
  ),
);

const moduleOf = (path: string) => /^modules\/([^/]+)/.exec(path)?.[1];

describe('imports', () => {
  it('are found', () => {
    expect(imports.length).toBeGreaterThan(1000);
  });

  it.each(['api', 'common'])('of %s/ reach no page or module', (layer) => {
    const wrong = imports.filter(
      ({ file, target }) =>
        file.startsWith(`${layer}/`) && /^(shell|modules)\//.test(target),
    );
    expect(wrong).toEqual([]);
  });

  it('of Lucide go through the list of icons, which gives a thing one', () => {
    const files = Object.entries(sources)
      .filter(([, source]) => source.includes(`from '@lucide/vue'`))
      .map(([path]) => path.replace('/src/', ''));
    expect(files.toSorted()).toEqual([
      // Sets how thick Lucide's lines are.
      'App.vue',
      'common/icons.ts',
      'common/utils/appIcon.ts',
      'common/utils/sfSymbol.ts',
    ]);
  });

  it('between modules go one way, except for the known pairs', () => {
    const edges = imports.flatMap(({ file, target }) => {
      const [from, to] = [moduleOf(file), moduleOf(target)];
      return from && to && from !== to ? [{ from, to }] : [];
    });
    const pairs = edges
      .filter(
        ({ from, to }) =>
          from < to &&
          edges.some((other) => other.from === to && other.to === from),
      )
      .map(({ from, to }) => `${from} ↔ ${to}`);
    expect([...new Set(pairs)].toSorted()).toEqual(KNOWN_PAIRS);
  });
});
