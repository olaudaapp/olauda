import { describe, expect, it } from 'vitest';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { scheduleChangeDays, scheduleChangeRows } from './scheduleChangeDays';

const lesson: Lesson = {
  id: 'math',
  day: 1,
  slot: 2,
  duration: 1,
  isDalton: false,
  subjectId: 'subject',
};
const change: Substitution = {
  id: 'moved',
  lessonId: lesson.id,
  weekStart: '2026-03-30',
  createdAt: '2026-03-26',
  cancelled: false,
  day: 3,
  slot: 5,
  room: 'B2',
  courseId: 'b',
};
const rows = scheduleChangeRows(
  [
    change,
    { ...change, id: 'past', day: null, slot: null, weekStart: '2026-03-23' },
    {
      ...change,
      id: 'later',
      day: 4,
      room: null,
      subject: 'Music',
      weekStart: '2026-04-06',
    },
    {
      ...change,
      id: 'cancelled',
      lessonId: 'art',
      day: null,
      slot: null,
      room: null,
      cancelled: true,
    },
    {
      ...change,
      id: 'yesterday',
      lessonId: 'music',
      day: 2,
      slot: null,
      room: null,
      duration: 2,
    },
  ],
  [lesson, { ...lesson, id: 'art', day: 3 }, { ...lesson, id: 'music' }],
  [{ id: 'subject', name: 'Math', courses: [{ id: 'b', name: 'B' }] }],
);
const today = '2026-04-01';
const days = (range: string, kind = 'all') =>
  scheduleChangeDays(rows, range, kind, today);
const ids = (range: string, kind = 'all') =>
  days(range, kind).flatMap(([, entries]) =>
    entries.map((row) => row.change.id),
  );

describe('group schedule changes', () => {
  it('groups moved lessons by their new date and period, keeping the original for editing', () => {
    expect(days('all').map(([date]) => date)).toEqual([
      today,
      '2026-04-09',
      '2026-03-31',
      '2026-03-23',
    ]);
    expect(ids('upcoming')).toEqual(['cancelled', 'moved', 'later']);
    const moved = rows[0]!;
    expect(isoDate(moved.originalDate)).toBe('2026-03-30');
    expect(moved.lesson).toMatchObject({
      courseId: 'b',
      courseName: 'B',
      slot: 5,
      room: 'B2',
    });
    expect(moved.original).toEqual(lesson);
  });
  it('combines date ranges with every applicable kind of change', () => {
    expect(ids('week')).toEqual(['yesterday', 'cancelled', 'moved']);
    expect(ids('week', 'cancelled')).toEqual(['cancelled']);
    expect(ids('week', 'time')).toEqual(['yesterday', 'moved']);
    expect(ids('week', 'room')).toEqual(['moved']);
    expect(ids('past', 'room')).toEqual(['past']);
    expect(ids('upcoming', 'subject')).toEqual(['later']);
  });
});
