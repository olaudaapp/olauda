import { describe, expect, it } from 'vitest';
import { noteShelfRoute, shelfCourseOfRoute } from './routes';
import { openShelf, type NoteShelf } from './shelves';

const shelf: NoteShelf = {
  key: 'german:gk',
  subjectId: 'german',
  subjectName: 'german',
  level: 'gk',
  courses: [
    { id: 'gk1', name: '1', isOwn: true },
    { id: 'gk2', name: '2', isOwn: false },
  ],
  isOwn: true,
  notes: [],
};

describe('noteShelfRoute', () => {
  it('leaves out the course a shelf opens with', () => {
    expect(noteShelfRoute('group', openShelf(shelf)).query).toEqual({});
  });

  it.each([['gk2'], [null]])('names the course %s read back from it', (id) => {
    const { query } = noteShelfRoute('group', openShelf(shelf, id));
    expect(shelfCourseOfRoute({ query: query as { course: string } })).toBe(id);
  });

  it('reads no course from a link without one', () => {
    expect(shelfCourseOfRoute({ query: {} })).toBeUndefined();
  });
});
