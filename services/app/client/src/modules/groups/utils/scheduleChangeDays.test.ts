import { describe, expect, it } from 'vitest';
import type { AbWeek, Lesson, Substitution } from '@/modules/schedule/types';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import { isoDate } from '@/modules/schedule/utils/weekday';
import {
  changeDayHeading,
  scheduleChangeDays,
  scheduleChangeRows,
  type ChangeKind,
  type ChangeRange,
} from './scheduleChangeDays';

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
  {
    ...scheduleOfGroup(null),
    lessons: [
      lesson,
      { ...lesson, id: 'art', day: 3 },
      { ...lesson, id: 'music' },
    ],
  },
  [{ id: 'subject', name: 'Math', courses: [{ id: 'b', name: 'B' }] }],
);
const today = '2026-04-01';
const days = (range: ChangeRange, kind: ChangeKind = 'all') =>
  scheduleChangeDays(rows, range, kind, today);
const ids = (range: ChangeRange, kind: ChangeKind = 'all') =>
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
  it('leaves out changes of lessons that are gone', () => {
    expect(scheduleChangeRows([change], scheduleOfGroup(null), [])).toEqual([]);
  });
  it('shows what was changed as the timetable of that week had it', () => {
    const [row] = scheduleChangeRows(
      [{ ...change, room: null, cancelled: true }],
      {
        ...scheduleOfGroup(null),
        lessons: [
          { ...lesson, room: 'before', validUntil: change.weekStart },
          { ...lesson, room: 'after', validFrom: '2026-12-01' },
        ],
      },
      [],
    );
    expect(row?.original.room).toBe('before');
  });
  it('leaves out changes of a week that no longer has the lesson', () => {
    const rowsIn = (week: AbWeek) =>
      scheduleChangeRows(
        [change],
        {
          timetables: scheduleOfGroup(null).timetables.map((timetable) => ({
            ...timetable,
            hasAbWeeks: true,
          })),
          lessons: [{ ...lesson, abWeek: 'A' }],
          abWeeks: [{ from: change.weekStart, week }],
        },
        [],
      );
    expect(rowsIn('A')).toHaveLength(1);
    expect(rowsIn('B')).toEqual([]);
  });
  it('names the days around today by how near they are, others by their weekday', () => {
    const heading = (date: string, locale = 'en') =>
      changeDayHeading(date, today, locale);
    expect(heading(today)).toEqual({ name: 'Today', date: 'April 1' });
    expect(heading('2026-03-31', 'de')).toEqual({
      name: 'Gestern',
      date: '31. März',
    });
    expect(heading('2026-04-02', 'fr')).toEqual({
      name: 'Demain',
      date: '2 avril',
    });
    expect(heading('2026-04-09')).toEqual({
      name: 'Thursday',
      date: 'April 9',
    });
    expect(heading('2025-12-18')).toEqual({
      name: 'Thursday',
      date: 'December 18, 2025',
    });
  });
});
