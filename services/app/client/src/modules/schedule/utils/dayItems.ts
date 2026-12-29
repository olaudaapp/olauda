import { noteDay } from '@/modules/notes/utils/shelves';
import type { NoteSummary } from '@/modules/notes/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import type { Task } from '@/modules/tasks/types';
import { isoDate } from '@/common/utils/isoDate';

export interface DayTask<T = Task> {
  task: T;
  archived: boolean;
}

export function tasksOnDay<T extends Pick<Task, 'id' | 'dueDate'>>(
  date: string,
  timeZone: string,
  current: readonly T[],
  archive: readonly T[],
): DayTask<T>[] {
  // A task can briefly be in both lists while an archive change is syncing.
  const due = new Map<string, DayTask<T>>();
  for (const list of [current, archive]) {
    for (const task of list) {
      if (
        !due.has(task.id) &&
        schoolDayOf(new Date(task.dueDate), timeZone) === date
      ) {
        due.set(task.id, { task, archived: list === archive });
      }
    }
  }
  return [...due.values()].sort(
    (a, b) => Date.parse(a.task.dueDate) - Date.parse(b.task.dueDate),
  );
}

export function notesOnDay<
  T extends Pick<NoteSummary, 'lessonDate' | 'createdAt'>,
>(date: string, notes: readonly T[]): T[] {
  return notes.filter((note) => isoDate(noteDay(note)) === date);
}
