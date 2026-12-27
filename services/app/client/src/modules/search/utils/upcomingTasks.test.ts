import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import { upcomingTasks } from './upcomingTasks';

const task = (id: string, dueDate: string) => ({ id, dueDate }) as Task;

describe('upcomingTasks', () => {
  it('lists what is open from today on, by due date', () => {
    const tasks = [
      task('later', '2026-12-14T07:00:00Z'),
      task('done', '2026-12-11T07:00:00Z'),
      task('this morning', '2026-12-10T07:00:00Z'),
      task('yesterday', '2026-12-09T07:00:00Z'),
      task('tomorrow', '2026-12-11T07:00:00Z'),
    ];
    const upcoming = upcomingTasks(tasks, {
      checkedIds: new Set(['done']),
      now: new Date('2026-12-10T12:00:00Z'),
      timeZone: 'Europe/Berlin',
    });
    expect(upcoming.map(({ id }) => id)).toEqual([
      'this morning',
      'tomorrow',
      'later',
    ]);
  });

  it('counts days in the group’s time zone', () => {
    const upcoming = upcomingTasks([task('late', '2026-12-10T20:00:00Z')], {
      checkedIds: new Set(),
      now: new Date('2026-12-10T23:30:00Z'),
      timeZone: 'Europe/Berlin',
    });
    expect(upcoming).toEqual([]);
  });
});
