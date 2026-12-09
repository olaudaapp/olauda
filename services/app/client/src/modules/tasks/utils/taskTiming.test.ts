import { describe, expect, it } from 'vitest';
import {
  allowsIndividualDates,
  assignmentDeadlineMinutes,
  defaultLatestDate,
  EXAM_LENGTHS_MINS,
  listedDueDate,
  resolveDueTime,
  timingPayload,
} from './taskTiming';

describe('task timing', () => {
  it('keeps the subject’s lesson only while the day has one', () => {
    expect(resolveDueTime({ kind: 'lesson' }, 3)).toEqual({
      kind: 'lesson',
      slot: 3,
    });
    expect(resolveDueTime({ kind: 'lesson' }, null)).toBeNull();
    expect(resolveDueTime({ kind: 'period', slot: 5 }, null)).toEqual({
      kind: 'period',
      slot: 5,
    });
    expect(resolveDueTime({ kind: 'time', minutes: 870 }, 2)).toEqual({
      kind: 'time',
      minutes: 870,
    });
  });

  it('lists a task under its day, or the first day of its range', () => {
    expect(listedDueDate({ kind: 'day', date: '2026-11-30', time: null })).toBe(
      '2026-11-30',
    );
    expect(
      listedDueDate({
        kind: 'individual',
        earliest: '2026-12-01',
        latest: '2026-12-08',
        inLessons: true,
      }),
    ).toBe('2026-12-01');
  });

  it('lets exams taken in turns have dates of their own', () => {
    expect(allowsIndividualDates('presentation')).toBe(true);
    expect(allowsIndividualDates('oral_exam')).toBe(true);
    expect(allowsIndividualDates('practical_exam')).toBe(true);
    expect(allowsIndividualDates('written_exam')).toBe(false);
    expect(allowsIndividualDates(null)).toBe(false);
  });

  it('ends a range a week after it starts, across months', () => {
    expect(defaultLatestDate('2026-11-26')).toBe('2026-12-03');
  });

  it('offers exam lengths in five-minute steps', () => {
    expect(EXAM_LENGTHS_MINS[0]).toBe(5);
    expect(EXAM_LENGTHS_MINS[1]).toBe(10);
    expect(EXAM_LENGTHS_MINS.every((mins) => mins % 5 === 0)).toBe(true);
  });

  it('serializes task timing for the API payload', () => {
    expect(
      timingPayload({
        due: {
          kind: 'day',
          date: '2026-11-30',
          time: { kind: 'lesson', slot: 2 },
        },
        lengthMins: null,
      }),
    ).toEqual({
      dueTime: { kind: 'lesson' },
      individualDates: null,
      lengthMins: null,
    });

    expect(
      timingPayload({
        due: {
          kind: 'day',
          date: '2026-11-30',
          time: { kind: 'period', slot: 4 },
        },
        lengthMins: 90,
      }),
    ).toEqual({
      dueTime: { kind: 'period', slot: 4 },
      individualDates: null,
      lengthMins: 90,
    });

    expect(
      timingPayload({
        due: {
          kind: 'day',
          date: '2026-11-30',
          time: { kind: 'time', minutes: 1080 },
        },
        lengthMins: null,
      }),
    ).toEqual({
      dueTime: { kind: 'time', minutes: 1080 },
      individualDates: null,
      lengthMins: null,
    });

    expect(
      timingPayload({
        due: {
          kind: 'individual',
          earliest: '2026-12-01',
          latest: '2026-12-08',
          inLessons: false,
        },
        lengthMins: 20,
      }),
    ).toEqual({
      dueTime: null,
      individualDates: { latestDate: '2026-12-08', inLessons: false },
      lengthMins: 20,
    });
  });

  it('reads deadline minutes only for assignments with a clock time', () => {
    expect(
      assignmentDeadlineMinutes({
        category: 'assignment',
        dueTime: { kind: 'time', minutes: 1080 },
      }),
    ).toBe(1080);
    expect(
      assignmentDeadlineMinutes({
        category: 'exam',
        dueTime: { kind: 'time', minutes: 1080 },
      }),
    ).toBeNull();
    expect(
      assignmentDeadlineMinutes({
        category: 'assignment',
        dueTime: { kind: 'lesson' },
      }),
    ).toBeNull();
  });
});
