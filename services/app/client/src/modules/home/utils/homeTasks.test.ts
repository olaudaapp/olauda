import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import { selectHomeTasks, tasksByDay, type HomeTaskOptions } from './homeTasks';

const timeZone = 'Europe/Berlin';

const task = (id: string, date: string, category = 'assignment') =>
  ({ id, dueDate: `${date}T12:00:00Z`, category }) as Task;

const ids = (tasks: readonly Task[]) => tasks.map(({ id }) => id);

describe('selectHomeTasks', () => {
  const tasks = [
    task('overdue', '2026-11-09'),
    task('today', '2026-11-11'),
    task('tomorrow', '2026-11-12'),
    task('later', '2026-11-20'),
    task('much-later', '2026-11-30'),
  ];
  const base = {
    now: new Date('2026-11-11T10:00:00'),
    today: '2026-11-11',
    isSchoolOver: false,
    timeZone,
  };
  const select = (options: Partial<HomeTaskOptions>) =>
    selectHomeTasks(tasks, { ...base, ...options });

  it('shows what is due until the day', () => {
    const { tasks: due, dueDays } = select({ dueBy: '2026-11-12' });
    expect(ids(due)).toEqual(['today', 'tomorrow']);
    expect(dueDays).toEqual(['2026-11-11', '2026-11-12']);
  });

  it('is done with the lessons of today once school is over', () => {
    const { tasks: due, dueDays } = select({
      dueBy: '2026-11-12',
      isSchoolOver: true,
    });
    expect(ids(due)).toEqual(['tomorrow']);
    expect(dueDays).toEqual(['2026-11-12']);
  });

  it('keeps a deadline in the evening until it is over', () => {
    const upload = {
      ...task('upload', '2026-11-11'),
      dueTime: { kind: 'time', minutes: 20 * 60 },
    } as Task;
    const at = (time: string) =>
      selectHomeTasks([upload], {
        ...base,
        now: new Date(`2026-11-11T${time}:00`),
        dueBy: '2026-11-12',
        isSchoolOver: true,
      }).dueDays;
    expect(at('19:59')).toEqual(['2026-11-11']);
    expect(at('20:00')).toBeNull();
  });

  it('falls back to the next tasks while nothing is due', () => {
    const selection = selectHomeTasks(tasks.slice(3), {
      ...base,
      dueBy: '2026-11-12',
    });
    expect(ids(selection.tasks)).toEqual(['later', 'much-later']);
    expect(selection.dueDays).toBeNull();
  });

  it('shows few of the next tasks and leaves out the one shown elsewhere', () => {
    expect(ids(select({ excludedId: 'today' }).tasks)).toEqual([
      'overdue',
      'tomorrow',
      'later',
    ]);
  });
});

describe('tasksByDay', () => {
  it('sorts the tasks into their days, exams first', () => {
    const days = tasksByDay(
      [
        task('b', '2026-11-19'),
        task('a', '2026-11-17'),
        task('exam', '2026-11-19', 'exam'),
        task('next-week', '2026-11-25'),
      ],
      { from: '2026-11-17', to: '2026-11-22', timeZone },
    );
    expect(days.map(({ date, tasks }) => [date, ids(tasks)])).toEqual([
      ['2026-11-17', ['a']],
      ['2026-11-19', ['exam', 'b']],
    ]);
  });
});
