import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import {
  deadlineLabelKey,
  deadlinesAfterDayEnd,
  deadlineTone,
  formatDeadlineCountdown,
  minutesUntilNextOpenDeadline,
} from './deadlines';

const TIME_ZONE = 'Europe/Berlin';
const TUESDAY = '2026-10-13T21:59:00.000Z'; // 2026-10-13 23:59 in Berlin
const WEDNESDAY = '2026-10-14T21:59:00.000Z';

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    category: 'assignment',
    type: 'homework',
    title: `Task ${id}`,
    subjectId: 'math',
    courseId: null,
    subjectName: 'courses.subjects.math',
    courseName: null,
    takesCourse: true,
    description: '',
    attachments: [],
    dueDate: TUESDAY,
    dueTime: { kind: 'time', minutes: 18 * 60 },
    individualDates: null,
    lengthMins: null,
    createdBy: null,
    createdByName: null,
    createdByEmail: null,
    editors: [],
    editorNote: '',
    canGenerateSolution: false,
    solution: null,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    private: false,
    revision: 1,
    ...overrides,
  };
}

describe('schedule deadlines', () => {
  it('picks only assignment deadlines strictly after end of day, earliest first', () => {
    const tasks = [
      makeTask('late', { dueTime: { kind: 'time', minutes: 20 * 60 } }),
      makeTask('early', { dueTime: { kind: 'time', minutes: 16 * 60 } }),
      makeTask('at-day-end', {
        dueTime: { kind: 'time', minutes: 13 * 60 + 15 },
      }),
      makeTask('in-class', { dueTime: { kind: 'lesson' } }),
      makeTask('period', { dueTime: { kind: 'period', slot: 3 } }),
      makeTask('exam', {
        category: 'exam',
        type: 'written_exam',
        dueTime: { kind: 'time', minutes: 19 * 60 },
      }),
      makeTask('other-day', {
        dueDate: WEDNESDAY,
        dueTime: { kind: 'time', minutes: 18 * 60 },
      }),
    ];

    const result = deadlinesAfterDayEnd(
      tasks,
      new Set(['late']),
      '2026-10-13',
      13 * 60 + 15,
      TIME_ZONE,
    );

    expect(result.map((d) => [d.task.id, d.minutes, d.completed])).toEqual([
      ['early', 16 * 60, false],
      ['late', 20 * 60, true],
    ]);
  });

  it('returns no deadlines when the day has no end of day', () => {
    expect(
      deadlinesAfterDayEnd(
        [makeTask('a')],
        new Set(),
        '2026-10-13',
        null,
        TIME_ZONE,
      ),
    ).toEqual([]);
  });

  it('colors completed deadlines as success and uncompleted ones as danger from 30 min before', () => {
    const due = 18 * 60;
    expect(
      deadlineTone(
        { minutes: due, completed: true },
        '2026-10-13',
        '2026-10-13',
        due - 5,
      ),
    ).toBe('success');
    expect(
      deadlineTone(
        { minutes: due, completed: true },
        '2026-10-12',
        '2026-10-13',
        9 * 60,
      ),
    ).toBe('success');

    expect(
      deadlineTone(
        { minutes: due, completed: false },
        '2026-10-13',
        '2026-10-13',
        due - 31,
      ),
    ).toBe('default');
    expect(
      deadlineTone(
        { minutes: due, completed: false },
        '2026-10-13',
        '2026-10-13',
        due - 30,
      ),
    ).toBe('danger');
    expect(
      deadlineTone(
        { minutes: due, completed: false },
        '2026-10-13',
        '2026-10-13',
        due + 10,
      ),
    ).toBe('danger');
    expect(
      deadlineTone(
        { minutes: due, completed: false },
        '2026-10-12',
        '2026-10-13',
        8 * 60,
      ),
    ).toBe('danger');
    expect(
      deadlineTone(
        { minutes: due, completed: false },
        '2026-10-14',
        '2026-10-13',
        23 * 60,
      ),
    ).toBe('default');
  });

  it('counts down to the next open deadline only once end of day is reached', () => {
    const dayEnd = 13 * 60 + 15;
    const deadlines = [
      { minutes: 16 * 60, completed: true },
      { minutes: 18 * 60, completed: false },
      { minutes: 20 * 60, completed: false },
    ];

    expect(
      minutesUntilNextOpenDeadline(deadlines, dayEnd, dayEnd - 1),
    ).toBeNull();
    expect(minutesUntilNextOpenDeadline(deadlines, dayEnd, dayEnd)).toBe(
      18 * 60 - dayEnd,
    );
    expect(minutesUntilNextOpenDeadline(deadlines, dayEnd, 18 * 60)).toBe(120);
    expect(minutesUntilNextOpenDeadline(deadlines, dayEnd, 20 * 60)).toBeNull();
    expect(minutesUntilNextOpenDeadline(deadlines, null, 14 * 60)).toBeNull();
  });

  it('keeps minutes below 2 hours and rounds to hours starting at 2', () => {
    expect(formatDeadlineCountdown(1)).toEqual({ unit: 'minutes', value: 1 });
    expect(formatDeadlineCountdown(30)).toEqual({ unit: 'minutes', value: 30 });
    expect(formatDeadlineCountdown(119)).toEqual({
      unit: 'minutes',
      value: 119,
    });
    expect(formatDeadlineCountdown(120)).toEqual({ unit: 'hours', value: 2 });
    expect(formatDeadlineCountdown(149)).toEqual({ unit: 'hours', value: 2 });
    expect(formatDeadlineCountdown(150)).toEqual({ unit: 'hours', value: 3 });
    expect(formatDeadlineCountdown(285)).toEqual({ unit: 'hours', value: 5 });
  });

  it('maps assignment types to their deadline label keys and defaults the rest', () => {
    expect(deadlineLabelKey('homework')).toBe('homework');
    expect(deadlineLabelKey('project')).toBe('project');
    expect(deadlineLabelKey('dalton')).toBe('dalton');
    expect(deadlineLabelKey('submission')).toBe('submission');
    expect(deadlineLabelKey('preparation')).toBe('preparation');
    expect(deadlineLabelKey(null)).toBe('default');
    expect(deadlineLabelKey('written_exam')).toBe('default');
  });
});
