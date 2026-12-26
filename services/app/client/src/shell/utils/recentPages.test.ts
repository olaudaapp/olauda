import { describe, expect, it } from 'vitest';
import {
  KEPT_PAGES_PER_GROUP,
  pageOfRoute,
  rememberPage,
  type RecentPage,
  type RecentPagesRecord,
} from './recentPages';

const task = (id: string, openedAt = 0, groupId = 'group'): RecentPage => ({
  groupId,
  kind: 'task',
  id,
  openedAt,
});

const idsOf = ({ pages }: RecentPagesRecord) => pages.map(({ id }) => id);

function open(...pages: RecentPage[]) {
  return pages.reduce<RecentPagesRecord | null>(
    (record, page) => rememberPage(record, 'user', page),
    null,
  )!;
}

describe('pageOfRoute', () => {
  it('knows an opened task and an opened note', () => {
    expect(
      pageOfRoute(
        { name: 'group-task', params: { groupId: 'g', taskId: 't' } },
        5,
      ),
    ).toEqual({ groupId: 'g', kind: 'task', id: 't', openedAt: 5 });
    expect(
      pageOfRoute(
        { name: 'group-note', params: { groupId: 'g', noteId: 'n' } },
        5,
      ),
    ).toEqual({ groupId: 'g', kind: 'note', id: 'n', openedAt: 5 });
  });

  it('leaves out every other page', () => {
    expect(
      pageOfRoute({ name: 'group-tasks', params: { groupId: 'g' } }, 5),
    ).toBeNull();
    expect(pageOfRoute({ name: 'groups', params: {} }, 5)).toBeNull();
  });
});

describe('rememberPage', () => {
  it('lists a new page on top', () => {
    expect(idsOf(open(task('a'), task('b')))).toEqual(['b', 'a']);
  });

  it('keeps the place of a page opened again', () => {
    const record = open(task('a', 1), task('b', 2), task('a', 3));
    expect(idsOf(record)).toEqual(['b', 'a']);
    expect(record.pages[1]!.openedAt).toBe(3);
  });

  it('pushes out the page not opened for the longest time', () => {
    const pages = Array.from({ length: KEPT_PAGES_PER_GROUP }, (_, i) =>
      task(`${i}`, i),
    );
    const record = open(...pages, task('0', 100), task('new', 101));
    expect(record.pages).toHaveLength(KEPT_PAGES_PER_GROUP);
    expect(idsOf(record)).toContain('0');
    expect(idsOf(record)).not.toContain('1');
  });

  it('counts each group on its own', () => {
    const pages = Array.from({ length: KEPT_PAGES_PER_GROUP }, (_, i) =>
      task(`${i}`, i),
    );
    const record = open(...pages, task('other', 100, 'other-group'));
    expect(record.pages).toHaveLength(KEPT_PAGES_PER_GROUP + 1);
  });

  it('starts anew for another user', () => {
    const record = rememberPage(open(task('a')), 'someone-else', task('b'));
    expect(record).toEqual({ userId: 'someone-else', pages: [task('b')] });
  });
});
