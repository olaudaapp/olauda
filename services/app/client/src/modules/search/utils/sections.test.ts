import { describe, expect, it } from 'vitest';
import { MAX_RESULTS, visibleSections } from './sections';
import type { SearchItem, SearchView } from '@/modules/search/types';

const item = (id: string, extra: Partial<SearchItem> = {}): SearchItem => ({
  id,
  label: id,
  kind: 'link',
  run: () => {},
  ...extra,
});

const view: SearchView = {
  title: 'Search',
  placeholder: '',
  resultsTitle: 'Results',
  sections: [
    {
      title: 'Pages',
      items: [
        item('tasks'),
        item('members', { parent: 'Settings', searchOnly: true }),
      ],
    },
    { title: 'Hidden', items: [item('delete', { searchOnly: true })] },
    { title: 'Actions', items: [item('task schedule', { kind: 'action' })] },
  ],
};

const ids = (sections: ReturnType<typeof visibleSections>) =>
  sections.map((section) => section.items.map(({ id }) => id));

describe('visibleSections', () => {
  it('browses without search-only items and drops sections left empty', () => {
    const sections = visibleSections(view, '  ');
    expect(sections.map(({ title }) => title)).toEqual(['Pages', 'Actions']);
    expect(ids(sections)).toEqual([['tasks'], ['task schedule']]);
  });

  it('ranks matches from every section, search-only ones included', () => {
    const sections = visibleSections(view, 'task');
    expect(sections).toHaveLength(1);
    expect(sections[0]?.title).toBe('Results');
    expect(ids(sections)).toEqual([['tasks', 'task schedule']]);
    expect(ids(visibleSections(view, 'delete'))).toEqual([['delete']]);
  });

  it('matches an item by the page it belongs to', () => {
    expect(ids(visibleSections(view, 'settings'))).toEqual([['members']]);
  });

  it('lists matches untitled in views without a results title', () => {
    const picker: SearchView = { ...view, resultsTitle: undefined };
    expect(visibleSections(picker, 'tasks')[0]?.title).toBeUndefined();
  });

  it('keeps only the best matches when many match', () => {
    const tasks = Array.from({ length: MAX_RESULTS + 5 }, (_, index) =>
      item(`task ${index}`, { searchOnly: true }),
    );
    const crowded: SearchView = {
      ...view,
      sections: [...view.sections, { items: tasks }],
    };
    const [results] = ids(visibleSections(crowded, 'task'));
    expect(results).toHaveLength(MAX_RESULTS);
    expect(results?.slice(0, 2)).toEqual(['tasks', 'task schedule']);
  });

  describe('with a text', () => {
    const text =
      'Photosynthesis takes place in the chloroplasts and needs light, water and carbon dioxide. The Calvin cycle then builds glucose from it.';
    const notes: SearchView = {
      ...view,
      sections: [
        ...view.sections,
        {
          items: [
            item('note', { description: 'Biology', text, searchOnly: true }),
            item('Calvin and Hobbes', { searchOnly: true }),
          ],
        },
      ],
    };
    const found = (query: string) => visibleSections(notes, query)[0]?.items;

    it('is found by any of its words, after what is named so', () => {
      expect(found('calvin')?.map(({ id }) => id)).toEqual([
        'Calvin and Hobbes',
        'note',
      ]);
      expect(found('biology glucose')?.map(({ id }) => id)).toEqual(['note']);
    });

    it('shows the words around the match behind the description', () => {
      expect(found('glucose')?.[0]?.description).toBe(
        'Biology, …cycle then builds glucose from it.',
      );
      expect(found('biology')?.[0]?.description).toMatch(
        /^Biology, Photosynthesis takes place/,
      );
    });

    it('allows typos only where it starts', () => {
      expect(found('photosyntesis')).toHaveLength(1);
      expect(found('glucoze')).toBeUndefined();
    });

    it('takes one or two letters only as a word of it', () => {
      const withWord = (query: string) =>
        visibleSections(
          {
            ...view,
            sections: [
              {
                items: [
                  item('note', { text: `${'x '.repeat(50)}The EU and euros` }),
                ],
              },
            ],
          },
          query,
        );
      expect(withWord('eu')).toHaveLength(1);
      expect(withWord('ur')).toEqual([]);
      expect(withWord('uro')).toHaveLength(1);
    });
  });

  it('lists nothing when nothing matches', () => {
    expect(visibleSections(view, 'xylophone')).toEqual([]);
  });
});
