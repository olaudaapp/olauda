import { describe, expect, it } from 'vitest';
import { sortByVisit, withVisitedGroup } from './recentGroups';

describe('withVisitedGroup', () => {
  it('puts the group visited last first, listing each once', () => {
    expect(withVisitedGroup(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(withVisitedGroup([], 'a')).toEqual(['a']);
  });

  it('forgets the groups visited longest ago', () => {
    const visited = Array.from({ length: 10 }, (_, i) => `${i}`);
    const next = withVisitedGroup(visited, 'new');
    expect(next).toHaveLength(10);
    expect(next[0]).toBe('new');
    expect(next).not.toContain('9');
  });
});

describe('sortByVisit', () => {
  const groups = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

  it('lists visited groups ahead of the others, which keep their order', () => {
    expect(sortByVisit(groups, ['c', 'left', 'b'])).toEqual([
      { id: 'c' },
      { id: 'b' },
      { id: 'a' },
      { id: 'd' },
    ]);
  });

  it('leaves the groups as they are before any visit', () => {
    expect(sortByVisit(groups, [])).toEqual(groups);
  });
});
