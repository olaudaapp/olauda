import { describe, expect, it } from 'vitest';
import {
  KEPT_SEARCHES,
  rememberSearch,
  searchesIn,
  type RecentSearch,
  type RecentSearchesRecord,
} from './recentSearches';

const remember = (
  searches: RecentSearch[],
  record: RecentSearchesRecord | null = null,
) =>
  searches.reduce<RecentSearchesRecord | null>(
    (current, search) => rememberSearch(current, 'me', search),
    record,
  );

const ids = (searches: RecentSearch[] | undefined) =>
  searches?.map(({ id }) => id);

describe('rememberSearch', () => {
  it('puts the last pick on top, once', () => {
    const record = remember([{ id: 'a' }, { id: 'b' }, { id: 'a' }]);
    expect(ids(record?.searches)).toEqual(['a', 'b']);
  });

  it('drops the oldest of the same group only', () => {
    const many = Array.from({ length: KEPT_SEARCHES + 1 }, (_, index) => ({
      id: `note-${index}`,
      groupId: 'g1',
    }));
    const record = remember([
      { id: 'change-theme' },
      { id: 'note-other', groupId: 'g2' },
      ...many,
    ]);
    const kept = ids(record?.searches);
    expect(kept).toHaveLength(KEPT_SEARCHES + 2);
    expect(kept).not.toContain('note-0');
    expect(kept).toContain('note-other');
    expect(kept).toContain('change-theme');
  });

  it('starts over for another user', () => {
    const record = remember([{ id: 'b' }], {
      userId: 'someone else',
      searches: [{ id: 'a' }],
    });
    expect(record).toEqual({ userId: 'me', searches: [{ id: 'b' }] });
  });
});

describe('searchesIn', () => {
  const record = remember([
    { id: 'change-theme' },
    { id: 'note-1', groupId: 'g1' },
    { id: 'note-2', groupId: 'g2' },
  ]);

  it('leaves out what another group has', () => {
    expect(ids(searchesIn(record, 'me', 'g1'))).toEqual([
      'note-1',
      'change-theme',
    ]);
    expect(ids(searchesIn(record, 'me', null))).toEqual(['change-theme']);
  });

  it('shows nobody the searches of someone else', () => {
    expect(searchesIn(record, 'someone else', 'g1')).toEqual([]);
    expect(searchesIn(record, undefined, 'g1')).toEqual([]);
  });
});
