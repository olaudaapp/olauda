import { describe, expect, it } from 'vitest';
import { notesOnDay, tasksOnDay } from './dayItems';

describe('the selected school day', () => {
  it('combines both task lists in due order in the group time zone', () => {
    const morning = { id: 'a', dueDate: '2026-03-28T23:15:00Z' };
    const evening = { id: 'b', dueDate: '2026-03-29T21:59:00Z' };
    const tomorrow = { id: 'c', dueDate: '2026-03-29T22:00:00Z' };
    expect(
      tasksOnDay(
        '2026-03-29',
        'Europe/Berlin',
        [evening, tomorrow],
        [morning, evening],
      ),
    ).toEqual([
      { task: morning, archived: true },
      { task: evening, archived: false },
    ]);
  });

  it('links to the current list while the archive still holds a previous copy', () => {
    const current = { id: 'a', dueDate: '2026-03-30T12:15:00Z' };
    const previous = { ...current, dueDate: '2026-03-30T11:00:00Z' };
    expect(tasksOnDay('2026-03-30', 'UTC', [current], [previous])).toEqual([
      { task: current, archived: false },
    ]);
  });

  it('uses the lesson day, falling back to the day a note was written', () => {
    const createdAt = '2026-05-04T10:00:00';
    const linked = { createdAt, lessonDate: '2026-05-01' };
    const unlinked = { createdAt, lessonDate: null };
    expect(notesOnDay('2026-05-04', [linked, unlinked])).toEqual([unlinked]);
    expect(notesOnDay('2026-05-01', [linked, unlinked])).toEqual([linked]);
  });
});
