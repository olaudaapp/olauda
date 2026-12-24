import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import type { Task } from '@/modules/tasks/types';
import { memberExams, type ExamDay } from './exams';

const exam = (id: string, date: string, overrides: Partial<Task> = {}) =>
  ({
    id,
    dueDate: `${date}T12:00:00Z`,
    category: 'exam',
    type: 'written_exam',
    takesCourse: true,
    subjectId: 'math',
    ...overrides,
  }) as Task;

/** Math in the second period of a Wednesday, 08:45–09:30. */
const today: ExamDay = {
  date: '2026-11-11',
  lessons: [
    { id: 'l', day: 3, slot: 2, duration: 1, subjectId: 'math' } as Lesson,
  ],
  config: DEFAULT_SCHEDULE_CONFIG,
  courses: [],
  timeZone: 'Europe/Berlin',
};

const at = (
  time: string,
  exams: Task[],
  schoolEnd: number | null = 13 * 60,
) => {
  const now = new Date(`2026-11-11T${time}:00`);
  const { next, done } = memberExams(exams, now, today, schoolEnd);
  return { next: next?.task.id, done: done?.id };
};

describe('memberExams', () => {
  const exams = [exam('today', '2026-11-11'), exam('later', '2026-11-20')];

  it('moves on to the next exam once the lesson of one is over', () => {
    expect(at('09:00', exams)).toEqual({ next: 'today', done: undefined });
    expect(at('09:30', exams)).toEqual({ next: 'later', done: 'today' });
  });

  it('goes by its own time and length', () => {
    const timed = exam('today', '2026-11-11', {
      dueTime: { kind: 'time', minutes: 600 },
      lengthMins: 90,
    });
    expect(at('11:00', [timed]).next).toBe('today');
    expect(at('11:30', [timed]).done).toBe('today');
  });

  it('waits for the end of school at no known time', () => {
    const elsewhere = exam('today', '2026-11-11', { subjectId: 'art' });
    expect(at('12:00', [elsewhere]).next).toBe('today');
    expect(at('13:00', [elsewhere]).done).toBe('today');
  });

  it('leaves out what is not surely an exam of the member', () => {
    expect(
      at('07:00', [
        exam('other-course', '2026-11-12', { takesCourse: false }),
        exam('typed-in', '2026-11-12', { subjectId: null }),
        exam('presentation', '2026-11-12', { type: 'presentation' }),
        exam('in-turns', '2026-11-12', {
          individualDates: { latestDate: '2026-11-19', inLessons: true },
        }),
        exam('homework', '2026-11-12', { category: 'assignment' }),
        exam('past', '2026-11-10'),
      ]).next,
    ).toBeUndefined();
  });
});
